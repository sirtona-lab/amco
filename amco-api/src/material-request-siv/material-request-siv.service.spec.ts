import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  MaterialRequestSide,
  MaterialRequestStatus,
  Prisma,
  Roles,
  SivStatus,
} from '@prisma/client';
import { MaterialRequestSivService } from './material-request-siv.service';

type MockedFn = jest.Mock<any, any>;

function createMockPrisma(overrides: Record<string, any> = {}) {
  const prisma: any = {
    $executeRawUnsafe: jest.fn().mockResolvedValue(undefined),
    materialRequestForm: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    materialRequestFormStatusLog: {
      create: jest.fn(),
    },
    materialRequestFormItem: {
      update: jest.fn(),
    },
    stockIssueVoucher: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    inventoryItem: {
      findMany: jest.fn(),
      update: jest.fn(),
    },
    inventoryMovement: {
      create: jest.fn(),
    },
  };
  prisma.$transaction = jest.fn(async (cb: any) => cb(prisma));
  return Object.assign(prisma, overrides);
}

const notifications = {
  createNotifications: jest.fn().mockResolvedValue([]),
};

const baseMrf = {
  id: 'mrf-1',
  requestorName: 'Alice',
  requestorDepartment: 'Operations',
  requestSide: MaterialRequestSide.OPERATION,
  status: MaterialRequestStatus.PENDING_APPROVAL,
  items: [
    {
      id: 'item-1',
      itemName: 'Bolt',
      unit: 'pcs',
      requestedQty: new Prisma.Decimal(10),
      issuedQty: null,
      availableQty: null,
      inventoryItemId: 'inv-1',
      stockNote: null,
    },
  ],
};

describe('MaterialRequestSivService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('requires Plant Manager for OPERATION side approvals', async () => {
    const prisma = createMockPrisma();
    prisma.materialRequestForm.findUnique.mockResolvedValue({
      ...baseMrf,
      status: MaterialRequestStatus.PENDING_APPROVAL,
    });
    prisma.materialRequestForm.update.mockResolvedValue({});

    const service = new MaterialRequestSivService(prisma as any, notifications as any);
    await service.approve(
      'mrf-1',
      { decision: 'APPROVE', comment: 'ok' } as any,
      { role: Roles.PlantManager },
    );

    expect((prisma.materialRequestForm.update as MockedFn).mock.calls[0][0].data.status).toBe(
      MaterialRequestStatus.APPROVED,
    );
    expect((prisma.materialRequestForm.update as MockedFn).mock.calls[1][0].data.status).toBe(
      MaterialRequestStatus.SENT_TO_STORE,
    );
  });

  it('blocks OFFICE side approval from non Deputy CEO', async () => {
    const prisma = createMockPrisma();
    prisma.materialRequestForm.findUnique.mockResolvedValue({
      ...baseMrf,
      requestSide: MaterialRequestSide.OFFICE,
    });

    const service = new MaterialRequestSivService(prisma as any, notifications as any);
    await expect(
      service.approve('mrf-1', { decision: 'APPROVE' } as any, { role: Roles.PlantManager }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('records stock check shortages and moves to PARTIALLY_FULFILLABLE', async () => {
    const prisma = createMockPrisma();
    prisma.materialRequestForm.findUnique.mockResolvedValue({
      ...baseMrf,
      status: MaterialRequestStatus.SENT_TO_STORE,
    });
    prisma.inventoryItem.findMany.mockResolvedValue([{ id: 'inv-1', stock: 2 }]);
    prisma.materialRequestForm.update.mockResolvedValue({});

    const service = new MaterialRequestSivService(prisma as any, notifications as any);
    await service.recordStockCheck('mrf-1', { note: 'checked' }, { role: Roles.StoreKeeper });

    const updates = (prisma.materialRequestForm.update as MockedFn).mock.calls.map(
      (call) => call[0].data.status,
    );
    expect(updates).toContain(MaterialRequestStatus.IN_STOCK_CHECK);
    expect(updates).toContain(MaterialRequestStatus.PARTIALLY_FULFILLABLE);
    expect((prisma.materialRequestFormItem.update as MockedFn).mock.calls[0][0].data.stockNote).toContain(
      'Insufficient stock',
    );
  });

  it('allows partial SIV creation after stock check', async () => {
    const prisma = createMockPrisma();
    prisma.materialRequestForm.findUnique.mockResolvedValue({
      ...baseMrf,
      status: MaterialRequestStatus.IN_STOCK_CHECK,
      items: [
        { ...baseMrf.items[0], availableQty: new Prisma.Decimal(5), requestedQty: new Prisma.Decimal(10) },
      ],
    });
    prisma.stockIssueVoucher.create.mockImplementation(async (args: any) => ({
      id: 'siv-1',
      ...args.data,
      items: args.data.items.create,
    }));
    prisma.materialRequestForm.update.mockResolvedValue({});

    const service = new MaterialRequestSivService(prisma as any, notifications as any);
    const siv = await service.createSiv(
      'mrf-1',
      { issuedToName: 'Alice', items: [{ mrfItemId: 'item-1', issuedQty: 5 }] },
      { role: Roles.StoreKeeper },
    );

    expect(siv.items[0].issuedQty.equals(new Prisma.Decimal(5))).toBe(true);
    expect((prisma.materialRequestForm.update as MockedFn).mock.calls.some((c) => c[0].data.status === MaterialRequestStatus.SIV_CREATED)).toBe(
      true,
    );
  });

  it('finalizes SIV, rechecks stock, and logs distribution', async () => {
    const prisma = createMockPrisma();
    prisma.stockIssueVoucher.findUnique
      .mockResolvedValueOnce({
        id: 'siv-1',
        sivNumber: 'SIV-1',
        mrfId: 'mrf-1',
        issuedToName: 'Alice',
        issuedBy: 'store',
        status: SivStatus.DRAFT,
        items: [
          {
            id: 'siv-item-1',
            mrfItemId: 'item-1',
            inventoryItemId: 'inv-1',
            itemName: 'Bolt',
            unit: 'pcs',
            issuedQty: new Prisma.Decimal(3),
            requestedQty: new Prisma.Decimal(10),
          },
        ],
        mrf: {
          ...baseMrf,
          status: MaterialRequestStatus.SIV_CREATED,
          items: [{ ...baseMrf.items[0], issuedQty: new Prisma.Decimal(0) }],
        },
      })
      .mockResolvedValueOnce({
        id: 'siv-1',
        items: [
          {
            id: 'siv-item-1',
            mrfItemId: 'item-1',
            inventoryItemId: 'inv-1',
            itemName: 'Bolt',
            unit: 'pcs',
            issuedQty: new Prisma.Decimal(3),
            requestedQty: new Prisma.Decimal(10),
          },
        ],
      });
    prisma.inventoryItem.findMany.mockResolvedValue([
      { id: 'inv-1', stock: 5, code: 'INV-1', nameEn: 'Bolt', nameAm: null, unitEn: 'pcs', unitAm: null },
    ]);
    prisma.stockIssueVoucher.update.mockResolvedValue({});
    prisma.materialRequestForm.findUnique.mockResolvedValue({ ...baseMrf, status: MaterialRequestStatus.CLOSED, items: baseMrf.items, statusLogs: [] });

    const service = new MaterialRequestSivService(prisma as any, notifications as any);
    await service.finalizeSiv('mrf-1', 'siv-1', {}, { role: Roles.StoreKeeper, id: 'store-user' });

    expect((prisma.inventoryItem.update as MockedFn).mock.calls[0][0].data.stock).toBe(2);
    expect(notifications.createNotifications).toHaveBeenCalled();
    const statusUpdates = (prisma.materialRequestForm.update as MockedFn).mock.calls.map(
      (c) => c[0].data.status,
    );
    expect(statusUpdates).toContain(MaterialRequestStatus.ISSUED);
    expect(statusUpdates).toContain(MaterialRequestStatus.CLOSED);
  });

  it('blocks issuing more than available stock on finalize', async () => {
    const prisma = createMockPrisma();
    prisma.stockIssueVoucher.findUnique.mockResolvedValue({
      id: 'siv-2',
      sivNumber: 'SIV-2',
      mrfId: 'mrf-2',
      issuedToName: 'Alice',
      issuedBy: 'store',
      status: SivStatus.DRAFT,
      items: [
        {
          id: 'siv-item-1',
          mrfItemId: 'item-1',
          inventoryItemId: 'inv-1',
          itemName: 'Bolt',
          unit: 'pcs',
          issuedQty: new Prisma.Decimal(6),
          requestedQty: new Prisma.Decimal(6),
        },
      ],
      mrf: {
        ...baseMrf,
        id: 'mrf-2',
        status: MaterialRequestStatus.SIV_CREATED,
        items: [{ ...baseMrf.items[0], id: 'item-1' }],
      },
    });
    prisma.inventoryItem.findMany.mockResolvedValue([
      { id: 'inv-1', stock: 5, code: 'INV-1', nameEn: 'Bolt', nameAm: null, unitEn: 'pcs', unitAm: null },
    ]);

    const service = new MaterialRequestSivService(prisma as any, notifications as any);
    await expect(service.finalizeSiv('mrf-2', 'siv-2', {}, { role: Roles.StoreKeeper })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('lists SIVs with linked MRF data', async () => {
    const prisma = createMockPrisma();
    prisma.stockIssueVoucher.findMany.mockResolvedValue([{ id: 'siv-1' }]);
    const service = new MaterialRequestSivService(prisma as any, notifications as any);
    const list = await service.listSivs();
    expect(list[0].id).toBe('siv-1');
  });

  it('resends distribution for store/inventory roles', async () => {
    const prisma = createMockPrisma();
    prisma.stockIssueVoucher.findUnique.mockResolvedValue({
      id: 'siv-1',
      sivNumber: 'SIV-1',
      mrf: { id: 'mrf-1', requestorName: 'Alice', requestorDepartment: 'Ops', requestSide: MaterialRequestSide.OPERATION, status: MaterialRequestStatus.SIV_CREATED },
    });
    prisma.stockIssueVoucher.update.mockResolvedValue({});
    const service = new MaterialRequestSivService(prisma as any, notifications as any);
    await service.resendDistribution('siv-1', {}, { role: Roles.StoreKeeper, id: 'store' });
    expect(notifications.createNotifications).toHaveBeenCalled();
  });
});
