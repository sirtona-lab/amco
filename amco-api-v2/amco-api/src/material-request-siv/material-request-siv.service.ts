import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  MaterialRequestForm,
  MaterialRequestSide,
  MaterialRequestStatus,
  NotificationType,
  Prisma,
  Roles,
  SivStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateMaterialRequestFormDto } from './dto/create-mrf.dto';
import { ApproveMrfDto } from './dto/approve-mrf.dto';
import { StockCheckDto } from './dto/stock-check.dto';
import { CreateSivDto } from './dto/create-siv.dto';
import { FinalizeSivDto } from './dto/finalize-siv.dto';

type AuthedUser = { id?: string; role?: Roles | 'SiteEngineer'; site?: string };

function normalizeRole(role?: Roles | 'SiteEngineer' | null): Roles | null {
  if (!role) return null;
  if (role === 'SiteEngineer') return Roles.Operations;
  return role;
}

@Injectable()
export class MaterialRequestSivService {
  private readonly schemaReady: Promise<void>;

  private readonly include = {
    items: {
      orderBy: { createdAt: 'asc' as const },
      include: {
        inventoryItem: {
          select: { id: true, nameAm: true, nameEn: true, code: true, stock: true, unitEn: true, unitAm: true },
        },
      },
    },
    statusLogs: {
      orderBy: { createdAt: 'asc' as const },
    },
    sivs: {
      orderBy: { createdAt: 'desc' as const },
      include: {
        items: true,
      },
    },
  };

  private readonly notificationConfig = {
    financeRoles: [Roles.FinanceBudget, Roles.FinancePayment],
    departmentRole: Roles.Operations,
  };

  constructor(private prisma: PrismaService, private notifications: NotificationsService) {
    this.schemaReady = this.ensureSchema();
  }

  async list(status?: MaterialRequestStatus) {
    await this.schemaReady;
    const where = status ? { status } : {};
    return this.prisma.materialRequestForm.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: this.include,
    });
  }

  async findOne(id: string) {
    await this.schemaReady;
    const mrf = await this.prisma.materialRequestForm.findUnique({
      where: { id },
      include: this.include,
    });
    if (!mrf) throw new NotFoundException('Material Request Form not found');
    return mrf;
  }

  async listSivs() {
    await this.schemaReady;
    return this.prisma.stockIssueVoucher.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        items: true,
        mrf: {
          select: {
            id: true,
            requestorName: true,
            requestorDepartment: true,
            requestSide: true,
            status: true,
            requestDate: true,
          },
        },
      },
    });
  }

  async getSiv(sivId: string) {
    await this.schemaReady;
    const siv = await this.prisma.stockIssueVoucher.findUnique({
      where: { id: sivId },
      include: {
        items: true,
        mrf: {
          include: this.include,
        },
      },
    });
    if (!siv) throw new NotFoundException('SIV not found');
    return siv;
  }

  async create(dto: CreateMaterialRequestFormDto, user?: AuthedUser) {
    await this.schemaReady;
    if (!user?.role || !['SiteEngineer', Roles.Operations, Roles.PlantManager].includes(user.role as Roles)) {
      throw new ForbiddenException('Only Site Engineer/Operations can raise a material request');
    }

    const items = this.normalizeItems(dto.items);
    const mrf = await this.prisma.materialRequestForm.create({
      data: {
        requestorName: dto.requestorName.trim(),
        requestorDepartment: dto.requestorDepartment.trim(),
        requestDate: dto.requestDate ? new Date(dto.requestDate) : new Date(),
        neededByDate: dto.neededByDate ? new Date(dto.neededByDate) : null,
        requestSide: dto.requestSide,
        status: MaterialRequestStatus.DRAFT,
        createdById: user.id ?? null,
        items: { create: items },
        statusLogs: {
          create: {
            action: 'Created',
            toStatus: MaterialRequestStatus.DRAFT,
            actorId: user.id ?? null,
            actorRole: normalizeRole(user.role),
          },
        },
      },
      include: this.include,
    });

    if (dto.submit) {
      return this.submit(mrf.id, user);
    }
    return mrf;
  }

  async submit(id: string, user?: AuthedUser) {
    await this.schemaReady;
    const mrf = await this.findOne(id);
    if (!([MaterialRequestStatus.DRAFT, MaterialRequestStatus.SUBMITTED] as MaterialRequestStatus[]).includes(mrf.status)) {
      throw new BadRequestException('MRF is not in a state that can be submitted');
    }
    if (!user?.role || !['SiteEngineer', Roles.Operations, Roles.PlantManager].includes(user.role as Roles)) {
      throw new ForbiddenException('Only the requestor can submit');
    }
    this.ensureHasPositiveItem(mrf.items);
    return this.prisma.$transaction(async (tx) => {
      if (mrf.status === MaterialRequestStatus.DRAFT) {
        await this.applyStatus(tx, mrf, MaterialRequestStatus.SUBMITTED, 'Submitted', user);
      }
      await this.applyStatus(
        tx,
        { ...mrf, status: MaterialRequestStatus.SUBMITTED },
        MaterialRequestStatus.PENDING_APPROVAL,
        'Pending approval',
        user,
      );
      return tx.materialRequestForm.findUnique({ where: { id }, include: this.include });
    });
  }

  async approve(id: string, dto: ApproveMrfDto, user: AuthedUser) {
    await this.schemaReady;
    const mrf = await this.findOne(id);
    const expectedRole =
      mrf.requestSide === MaterialRequestSide.OPERATION ? Roles.PlantManager : Roles.DeputyCEO;
    if (normalizeRole(user.role) !== expectedRole) {
      throw new ForbiddenException('Incorrect approver for this request side');
    }
    if (!([MaterialRequestStatus.PENDING_APPROVAL, MaterialRequestStatus.SUBMITTED] as MaterialRequestStatus[]).includes(mrf.status)) {
      throw new BadRequestException('MRF is not awaiting approval');
    }
    this.ensureHasPositiveItem(mrf.items);
    if (dto.decision === 'REJECT') {
      return this.reject(id, dto.comment ?? null, user);
    }

    return this.prisma.$transaction(async (tx) => {
      await this.applyStatus(
        tx,
        mrf,
        MaterialRequestStatus.APPROVED,
        'Approved',
        user,
        dto.comment ?? null,
        {
          approvedById: user.id ?? null,
          approvedByRole: normalizeRole(user.role),
        },
      );
      await this.applyStatus(
        tx,
        { ...mrf, status: MaterialRequestStatus.APPROVED },
        MaterialRequestStatus.SENT_TO_STORE,
        'Sent to Store',
        user,
        dto.comment ?? null,
        { sentToStoreAt: new Date() },
      );
      return tx.materialRequestForm.findUnique({ where: { id }, include: this.include });
    });
  }

  async reject(id: string, comment: string | null, user: AuthedUser) {
    await this.schemaReady;
    const mrf = await this.findOne(id);
    if (!([MaterialRequestStatus.PENDING_APPROVAL, MaterialRequestStatus.SUBMITTED] as MaterialRequestStatus[]).includes(mrf.status)) {
      throw new BadRequestException('MRF is not awaiting approval');
    }
    return this.prisma.$transaction(async (tx) => {
      await this.applyStatus(tx, mrf, MaterialRequestStatus.REJECTED, 'Rejected', user, comment);
      return tx.materialRequestForm.findUnique({ where: { id }, include: this.include });
    });
  }

  async recordStockCheck(id: string, dto: StockCheckDto, user: AuthedUser) {
    await this.schemaReady;
    const mrf = await this.findOne(id);
    if (!mrf.items?.length) {
      throw new BadRequestException('No items to check');
    }
    const storeRoles = new Set<Roles>([Roles.StoreKeeper, Roles.InventoryManager]);
    if (!storeRoles.has(normalizeRole(user.role) as Roles)) {
      throw new ForbiddenException('Only store or inventory roles can perform stock check');
    }
    if (
      !([
        MaterialRequestStatus.SENT_TO_STORE,
        MaterialRequestStatus.IN_STOCK_CHECK,
        MaterialRequestStatus.PARTIALLY_FULFILLABLE,
      ] as MaterialRequestStatus[]).includes(mrf.status)
    ) {
      throw new BadRequestException('MRF is not ready for stock check');
    }

    const itemIds = mrf.items
      .map((it) => it.inventoryItemId)
      .filter((id): id is string => !!id);
    const inventory = itemIds.length
      ? await this.prisma.inventoryItem.findMany({
          where: { id: { in: itemIds } },
          select: { id: true, stock: true },
        })
      : [];
    const stockMap = new Map<string, number>();
    for (const inv of inventory) stockMap.set(inv.id, inv.stock ?? 0);

    const shortageNotes: string[] = [];

    return this.prisma.$transaction(async (tx) => {
      if (mrf.status !== MaterialRequestStatus.IN_STOCK_CHECK) {
        await this.applyStatus(tx, mrf, MaterialRequestStatus.IN_STOCK_CHECK, 'Stock check', user, dto.note);
      }

      for (const item of mrf.items) {
        const available = item.inventoryItemId ? stockMap.get(item.inventoryItemId) ?? 0 : null;
        const requested = Number(item.requestedQty);
        let stockNote: string | null = item.stockNote ?? null;
        if (available !== null) {
          if (available < requested) {
            stockNote = `Insufficient stock: available ${available}, requested ${requested}`;
            shortageNotes.push(stockNote);
          } else {
            stockNote = `Stock OK: available ${available}, requested ${requested}`;
          }
        }
        await tx.materialRequestFormItem.update({
          where: { id: item.id },
          data: {
            availableQty: available !== null ? new Prisma.Decimal(available) : item.availableQty ?? null,
            stockNote,
          },
        });
      }

      if (shortageNotes.length) {
        await this.applyStatus(
          tx,
          { ...mrf, status: MaterialRequestStatus.IN_STOCK_CHECK },
          MaterialRequestStatus.PARTIALLY_FULFILLABLE,
          'Stock check - shortage',
          user,
          shortageNotes.join('; '),
        );
      }

      return tx.materialRequestForm.findUnique({ where: { id }, include: this.include });
    });
  }

  async createSiv(mrfId: string, dto: CreateSivDto, user: AuthedUser) {
    await this.schemaReady;
    const mrf = await this.findOne(mrfId);
    const storeRoles = new Set<Roles>([Roles.StoreKeeper, Roles.InventoryManager]);
    if (!storeRoles.has(normalizeRole(user.role) as Roles)) {
      throw new ForbiddenException('Only store or inventory roles can create SIV');
    }
    if (
      !([
        MaterialRequestStatus.SENT_TO_STORE,
        MaterialRequestStatus.IN_STOCK_CHECK,
        MaterialRequestStatus.PARTIALLY_FULFILLABLE,
      ] as MaterialRequestStatus[]).includes(mrf.status)
    ) {
      throw new BadRequestException('MRF is not ready for SIV');
    }
    if (dto.issuedToName.trim() !== mrf.requestorName) {
      throw new BadRequestException('SIV must be issued to the original requestor');
    }

    const itemsById = new Map(mrf.items.map((it) => [it.id, it]));
    const preparedItems = dto.items.map((incoming, idx) => {
      const item = itemsById.get(incoming.mrfItemId);
      if (!item) throw new BadRequestException(`Item ${idx + 1} not found on request`);
      const issuedQty = Number(incoming.issuedQty);
      if (!Number.isFinite(issuedQty) || issuedQty <= 0) {
        throw new BadRequestException(`Issued quantity for item ${item.itemName} must be > 0`);
      }
      const requested = Number(item.requestedQty);
      if (issuedQty > requested) {
        throw new BadRequestException(`Issued quantity exceeds requested amount for ${item.itemName}`);
      }
      if (item.availableQty != null && Number(item.availableQty) < issuedQty) {
        throw new BadRequestException(
          `Insufficient stock for ${item.itemName}: available ${item.availableQty}, issued ${issuedQty}`,
        );
      }
      return {
        item,
        issuedQty: new Prisma.Decimal(issuedQty),
        requestedQty: new Prisma.Decimal(requested),
      };
    });

    return this.prisma.$transaction(async (tx) => {
      const siv = await tx.stockIssueVoucher.create({
        data: {
          sivNumber: this.generateSivCode(),
          mrfId,
          issuedToName: dto.issuedToName.trim(),
          issuedBy: user.id ?? user.role ?? 'storekeeper',
          status: SivStatus.DRAFT,
          items: {
            create: preparedItems.map(({ item, issuedQty, requestedQty }) => ({
              mrfItemId: item.id,
              inventoryItemId: item.inventoryItemId ?? null,
              itemName: item.itemName,
              unit: item.unit,
              requestedQty,
              issuedQty,
            })),
          },
        },
        include: { items: true },
      });

      await this.applyStatus(
        tx,
        mrf,
        MaterialRequestStatus.SIV_CREATED,
        'SIV prepared',
        user,
        dto.note ?? null,
      );

      return { ...siv, mrfId };
    });
  }

  async finalizeSiv(mrfId: string, sivId: string, dto: FinalizeSivDto, user: AuthedUser) {
    await this.schemaReady;
    const siv = await this.prisma.stockIssueVoucher.findUnique({
      where: { id: sivId },
      include: { items: true, mrf: { include: { items: true } } },
    });
    if (!siv || siv.mrfId !== mrfId) {
      throw new NotFoundException('SIV not found for this request');
    }
    const mrf = siv.mrf;
    const storeRoles = new Set<Roles>([Roles.StoreKeeper, Roles.InventoryManager]);
    if (!storeRoles.has(normalizeRole(user.role) as Roles)) {
      throw new ForbiddenException('Only store or inventory roles can issue SIV');
    }
    if (siv.status !== SivStatus.DRAFT) {
      throw new BadRequestException('SIV already issued');
    }
    if (siv.issuedToName !== mrf.requestorName) {
      throw new BadRequestException('SIV issued_to_name must match requestor');
    }

    const inventoryIds = siv.items.map((i) => i.inventoryItemId).filter((id): id is string => !!id);
    const inventory = inventoryIds.length
      ? await this.prisma.inventoryItem.findMany({
          where: { id: { in: inventoryIds } },
          select: { id: true, stock: true, code: true, nameAm: true, nameEn: true, unitEn: true, unitAm: true },
        })
      : [];
    const stockMap = new Map<string, { stock: number; nameEn: string | null; nameAm: string | null; unit: string | null; code: string | null }>();
    for (const inv of inventory) {
      stockMap.set(inv.id, {
        stock: inv.stock ?? 0,
        nameEn: inv.nameEn ?? null,
        nameAm: inv.nameAm ?? null,
        unit: inv.unitEn ?? inv.unitAm ?? null,
        code: inv.code ?? null,
      });
    }

    const itemsById = new Map(mrf.items.map((it) => [it.id, it]));

    const insufficients: string[] = [];
    for (const item of siv.items) {
      const mrfItem = itemsById.get(item.mrfItemId ?? '');
      const requested = Number(mrfItem?.requestedQty ?? item.requestedQty ?? 0);
      const issued = Number(item.issuedQty);
      if (issued > requested) {
        throw new BadRequestException(`Issued quantity exceeds requested amount for ${item.itemName}`);
      }
      if (item.inventoryItemId) {
        const inv = stockMap.get(item.inventoryItemId);
        const available = inv?.stock ?? 0;
        if (issued > available) {
          insufficients.push(`Insufficient stock for ${item.itemName}: available ${available}, issued ${issued}`);
        }
      }
    }

    if (insufficients.length) {
      throw new BadRequestException(insufficients.join('; '));
    }

    const issuedAt = new Date();

    const updatedSiv = await this.prisma.$transaction(async (tx) => {
      for (const item of siv.items) {
        const mrfItem = itemsById.get(item.mrfItemId ?? '');
        const issuedNumber = Number(item.issuedQty);

        if (item.inventoryItemId) {
          const inv = stockMap.get(item.inventoryItemId);
          const current = inv?.stock ?? 0;
          const nextStock = Math.max(0, current - Math.round(issuedNumber));
          await tx.inventoryItem.update({
            where: { id: item.inventoryItemId },
            data: { stock: nextStock },
          });

          await tx.inventoryMovement.create({
            data: {
              item: { connect: { id: item.inventoryItemId } },
              type: 'Issue',
              department: mrf.requestorDepartment,
              reference: mrf.id,
              sku: inv?.code ?? null,
              name: inv?.nameEn ?? inv?.nameAm ?? item.itemName,
              qtyIn: null,
              qtyOut: new Prisma.Decimal(Math.round(issuedNumber)),
              balance: new Prisma.Decimal(nextStock),
              status: 'Posted',
              date: issuedAt,
            },
          });
        }

        if (mrfItem) {
          const existingIssued = Number(mrfItem.issuedQty ?? 0);
          await tx.materialRequestFormItem.update({
            where: { id: mrfItem.id },
            data: { issuedQty: new Prisma.Decimal(existingIssued + issuedNumber) },
          });
        }
      }

      await tx.stockIssueVoucher.update({
        where: { id: sivId },
        data: { status: SivStatus.ISSUED, issueDate: issuedAt, issuedBy: user.id ?? user.role ?? siv.issuedBy },
      });

      await this.applyStatus(
        tx,
        mrf,
        MaterialRequestStatus.ISSUED,
        'Issued',
        user,
        dto.note ?? null,
      );
      await this.applyStatus(
        tx,
        { ...mrf, status: MaterialRequestStatus.ISSUED },
        MaterialRequestStatus.CLOSED,
        'Closed',
        user,
        dto.note ?? null,
        { closedAt: new Date() },
      );

      return tx.stockIssueVoucher.findUnique({ where: { id: sivId }, include: { items: true } });
    });

    await this.distributeSivCopies(sivId, mrf, updatedSiv!, dto, user);
    return this.findOne(mrfId);
  }

  async resendDistribution(
    sivId: string,
    dto: { notifyFinance?: boolean; notifyDepartment?: boolean },
    user: AuthedUser,
  ) {
    await this.schemaReady;
    const siv = await this.prisma.stockIssueVoucher.findUnique({
      where: { id: sivId },
      include: { mrf: true },
    });
    if (!siv) throw new NotFoundException('SIV not found');
    if (normalizeRole(user.role) !== Roles.StoreKeeper && normalizeRole(user.role) !== Roles.InventoryManager) {
      throw new ForbiddenException('Only store or inventory roles can resend distributions');
    }
    await this.distributeSivCopies(
      sivId,
      siv.mrf as any,
      siv,
      { notifyFinance: dto.notifyFinance, notifyDepartment: dto.notifyDepartment },
      user,
    );
    return this.prisma.stockIssueVoucher.findUnique({ where: { id: sivId }, include: { items: true, mrf: true } });
  }

  private normalizeItems(items: CreateMaterialRequestFormDto['items']) {
    if (!items || !Array.isArray(items) || !items.length) {
      throw new BadRequestException('At least one item is required');
    }
    return items.map((item, idx) => {
      const requested = Number(item.requestedQty);
      if (!Number.isFinite(requested) || requested <= 0) {
        throw new BadRequestException(`Item ${idx + 1} quantity must be greater than zero`);
      }
      return {
        inventoryItemId: item.inventoryItemId ?? null,
        itemName: item.itemName.trim(),
        unit: item.unit.trim(),
        requestedQty: new Prisma.Decimal(requested),
        remarks: item.remarks?.trim() ?? null,
      };
    });
  }

  private ensureHasPositiveItem(items: Array<{ requestedQty: any }>) {
    const hasPositive = (items ?? []).some((item) => {
      const qty = Number(item.requestedQty);
      return Number.isFinite(qty) && qty > 0;
    });
    if (!hasPositive) {
      throw new BadRequestException('MRF cannot be approved without at least one item');
    }
  }

  private generateSivCode(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const suffix = Math.random().toString(36).slice(-4).toUpperCase();
    return `SIV-${year}${month}${day}-${suffix}`;
  }

  private async applyStatus(
    tx: Prisma.TransactionClient,
    mrf: MaterialRequestForm,
    to: MaterialRequestStatus,
    action: string,
    actor?: AuthedUser | null,
    notes?: string | null,
    extraData?: Prisma.MaterialRequestFormUpdateInput,
  ) {
    await tx.materialRequestForm.update({
      where: { id: mrf.id },
      data: {
        status: to,
        updatedAt: new Date(),
        ...(to === MaterialRequestStatus.SENT_TO_STORE ? { sentToStoreAt: new Date() } : {}),
        ...(to === MaterialRequestStatus.CLOSED ? { closedAt: new Date() } : {}),
        ...(extraData ?? {}),
      },
    });
    await tx.materialRequestFormStatusLog.create({
      data: {
        mrfId: mrf.id,
        fromStatus: mrf.status,
        toStatus: to,
        action,
        notes: notes ?? null,
        actorId: actor?.id ?? null,
        actorRole: normalizeRole(actor?.role),
      },
    });
  }

  private async distributeSivCopies(
    sivId: string,
    mrf: MaterialRequestForm,
    siv: { sivNumber: string } | null,
    dto: FinalizeSivDto,
    user: AuthedUser,
  ) {
    const financeRecipients = dto.notifyFinance === false ? [] : this.notificationConfig.financeRoles.map((role) => ({ role }));
    const departmentRecipients =
      dto.notifyDepartment === false || !this.notificationConfig.departmentRole
        ? []
        : [{ role: this.notificationConfig.departmentRole }];
    const recipients = [...financeRecipients, ...departmentRecipients];
    if (!recipients.length) return;
    const message = `SIV ${siv?.sivNumber ?? sivId} issued to ${mrf.requestorName} (${mrf.requestorDepartment})`;
    await this.notifications.createNotifications({
      type: NotificationType.GENERAL,
      title: `SIV ${siv?.sivNumber ?? ''}`.trim(),
      message,
      triggeredById: user.id ?? null,
      recipients,
      meta: {
        mrfId: mrf.id,
        sivId,
        sivNumber: siv?.sivNumber ?? null,
        requestor: mrf.requestorName,
        department: mrf.requestorDepartment,
        link: `/inventory/mrf-siv?sivId=${sivId}`,
      },
    });
    const now = new Date();
    await this.prisma.stockIssueVoucher.update({
      where: { id: sivId },
      data: {
        sentToFinanceAt: financeRecipients.length ? now : undefined,
        sentToDepartmentAt: departmentRecipients.length ? now : undefined,
      },
    });
  }

  private async ensureSchema(): Promise<void> {
    await this.prisma.$executeRawUnsafe(`
      DO $$ BEGIN
        CREATE TYPE "MaterialRequestSide" AS ENUM ('OPERATION','OFFICE');
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$;
    `);

    await this.prisma.$executeRawUnsafe(`
      DO $$ BEGIN
        CREATE TYPE "MaterialRequestStatus" AS ENUM ('DRAFT','SUBMITTED','PENDING_APPROVAL','APPROVED','REJECTED','SENT_TO_STORE','IN_STOCK_CHECK','PARTIALLY_FULFILLABLE','SIV_CREATED','ISSUED','CLOSED');
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$;
    `);

    await this.prisma.$executeRawUnsafe(`
      DO $$ BEGIN
        CREATE TYPE "SivStatus" AS ENUM ('DRAFT','ISSUED');
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$;
    `);

    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "MaterialRequestForm" (
        "id" TEXT PRIMARY KEY,
        "requestorName" TEXT NOT NULL,
        "requestorDepartment" TEXT NOT NULL,
        "requestDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "neededByDate" TIMESTAMP(3),
        "requestSide" "MaterialRequestSide" NOT NULL,
        "status" "MaterialRequestStatus" NOT NULL DEFAULT 'DRAFT',
        "createdById" TEXT,
        "approvedById" TEXT,
        "approvedByRole" "Roles",
        "sentToStoreAt" TIMESTAMP(3),
        "closedAt" TIMESTAMP(3),
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "MaterialRequestFormItem" (
        "id" TEXT PRIMARY KEY,
        "mrfId" TEXT NOT NULL REFERENCES "MaterialRequestForm"("id") ON DELETE CASCADE,
        "inventoryItemId" TEXT,
        "itemName" TEXT NOT NULL,
        "unit" TEXT NOT NULL,
        "requestedQty" DECIMAL(18,3) NOT NULL,
        "issuedQty" DECIMAL(18,3),
        "availableQty" DECIMAL(18,3),
        "remarks" TEXT,
        "stockNote" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "MaterialRequestFormItem_inventoryItemId_fkey"
          FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE SET NULL ON UPDATE CASCADE
      );
    `);

    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "MaterialRequestFormStatusLog" (
        "id" TEXT PRIMARY KEY,
        "mrfId" TEXT NOT NULL REFERENCES "MaterialRequestForm"("id") ON DELETE CASCADE,
        "actorId" TEXT,
        "actorRole" "Roles",
        "action" TEXT NOT NULL,
        "fromStatus" "MaterialRequestStatus",
        "toStatus" "MaterialRequestStatus" NOT NULL,
        "notes" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "StockIssueVoucher" (
        "id" TEXT PRIMARY KEY,
        "sivNumber" TEXT NOT NULL UNIQUE,
        "mrfId" TEXT NOT NULL REFERENCES "MaterialRequestForm"("id") ON DELETE CASCADE,
        "issuedToName" TEXT NOT NULL,
        "issuedBy" TEXT NOT NULL,
        "issueDate" TIMESTAMP(3),
        "status" "SivStatus" NOT NULL DEFAULT 'DRAFT',
        "sentToFinanceAt" TIMESTAMP(3),
        "sentToDepartmentAt" TIMESTAMP(3),
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "StockIssueItem" (
        "id" TEXT PRIMARY KEY,
        "sivId" TEXT NOT NULL REFERENCES "StockIssueVoucher"("id") ON DELETE CASCADE,
        "mrfItemId" TEXT REFERENCES "MaterialRequestFormItem"("id") ON DELETE SET NULL,
        "inventoryItemId" TEXT REFERENCES "InventoryItem"("id") ON DELETE SET NULL,
        "itemName" TEXT NOT NULL,
        "unit" TEXT NOT NULL,
        "requestedQty" DECIMAL(18,3),
        "issuedQty" DECIMAL(18,3) NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await this.prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "MaterialRequestFormItem_mrfId_idx" ON "MaterialRequestFormItem"("mrfId");`);
    await this.prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "MaterialRequestFormItem_inventory_idx" ON "MaterialRequestFormItem"("inventoryItemId");`);
    await this.prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "MaterialRequestFormStatusLog_mrfId_idx" ON "MaterialRequestFormStatusLog"("mrfId");`);
    await this.prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "StockIssueVoucher_mrfId_idx" ON "StockIssueVoucher"("mrfId");`);
    await this.prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "StockIssueItem_sivId_idx" ON "StockIssueItem"("sivId");`);
  }
}
