import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { CreateMaterialRequestDto } from './dto/create-material-request.dto';
import {
  MaterialRequestActionDto,
  MaterialRequestActionType,
} from './dto/material-request-action.dto';
import { MaterialRequestStage, MaterialRequestSide, Prisma, Roles } from '@prisma/client';
import { PrService } from '../pr/pr.service';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';

type AuthedUser = { id: string; role: Roles | 'SiteEngineer'; site?: string; email?: string };

function normalizeRole(role: Roles | 'SiteEngineer'): Roles {
  return role === 'SiteEngineer' ? Roles.Operations : role;
}

async function ensureInventoryItem(
  prisma: PrismaService,
  item: { name: string; unit: string; note?: string | null },
): Promise<string> {
  const count = await prisma.inventoryItem.count();
  const code = `AMCO-ITEM-${count + 1}`;
  const created = await prisma.inventoryItem.create({
    data: {
      code,
      nameAm: item.name,
      nameEn: item.name,
      unitEn: item.unit,
      unitAm: item.unit,
      stock: 0,
      notes: item.note ?? null,
    },
  });
  return created.id;
}

@Injectable()
export class MaterialRequestService {
  private readonly schemaReady: Promise<void>;

  constructor(private prisma: PrismaService, private prService: PrService) {
    this.schemaReady = this.ensureSchema();
  }

  private readonly include = {
    items: {
      orderBy: { createdAt: 'asc' as const },
    },
    approvals: {
      orderBy: { createdAt: 'asc' as const },
    },
    purchaseRequisitions: {
      orderBy: { createdAt: 'desc' as const },
      select: {
        id: true,
        refNo: true,
        stage: true,
        createdAt: true,
        sivNo: true,
        sivIssuedAt: true,
        sivIssuedBy: true,
      },
    },
  };

  private async normalizeAndEnsureItems(
    items: CreateMaterialRequestDto['items'],
  ): Promise<
    {
      name: string;
      quantity: Prisma.Decimal;
      unit: string;
      note: string | null;
      inventoryItemId: string | null;
    }[]
  > {
    if (!Array.isArray(items) || !items.length) {
      throw new BadRequestException('At least one item is required');
    }
    const result: {
      name: string;
      quantity: Prisma.Decimal;
      unit: string;
      note: string | null;
      inventoryItemId: string | null;
    }[] = [];
    for (const item of items) {
      const name = item.name?.trim();
      const unit = item.unit?.trim();
      const qty = Number(item.quantity);
      if (!name) throw new BadRequestException('Item name is required');
      if (!unit) throw new BadRequestException('Item unit is required');
      if (!Number.isFinite(qty) || qty <= 0) throw new BadRequestException('Item quantity must be greater than zero');
      let inventoryItemId = item.inventoryItemId ?? null;
      if (!inventoryItemId) {
        inventoryItemId = await ensureInventoryItem(this.prisma, { name, unit, note: item.note ?? null });
      }
      result.push({
        name,
        quantity: new Prisma.Decimal(qty),
        unit,
        note: item.note?.trim() ?? null,
        inventoryItemId,
      });
    }
    return result;
  }

  private hasSivColumns: boolean | null = null;

  private async ensureSivColumns(): Promise<boolean> {
    if (this.hasSivColumns !== null) return this.hasSivColumns;
    const columns = await this.prisma.$queryRawUnsafe<Array<{ column_name: string }>>(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'MaterialRequest'`,
    );
    const names = new Set((columns ?? []).map((c) => c.column_name));
    this.hasSivColumns = names.has('sivNo') && names.has('sivIssuedAt') && names.has('sivIssuedBy');
    return this.hasSivColumns;
  }

  private generateSivCode(date = new Date()): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const suffix = Math.random().toString(36).slice(-4).toUpperCase();
    return `SIV-${year}${month}${day}-${suffix}`;
  }

  private async ensureMrSiv(
    tx: Prisma.TransactionClient,
    mr: { id: string; refNo: string; sivNo: string | null; sivIssuedAt: Date | null; sivIssuedBy: string | null; site?: string | null },
  ) {
    const hasColumns = await this.ensureSivColumns();
    if (!hasColumns) return;
    if (mr.sivNo && mr.sivIssuedAt && mr.sivIssuedBy) return;
    const sivNo = mr.sivNo ?? this.generateSivCode();
    const issuedAt = mr.sivIssuedAt ?? new Date();
    const issuedBy = mr.sivIssuedBy ?? mr.site ?? 'Inventory';
    await tx.$executeRawUnsafe(
      `UPDATE "MaterialRequest" SET "sivNo" = $1, "sivIssuedAt" = $2, "sivIssuedBy" = $3 WHERE "id" = $4`,
      sivNo,
      issuedAt,
      issuedBy,
      mr.id,
    );
  }
  private sivsBackfilled = false;

  async create(dto: CreateMaterialRequestDto, user?: AuthedUser) {
    await this.schemaReady;
    const isSiteEngineer = user?.role === 'SiteEngineer';
    if (!user || (!isSiteEngineer && user.role !== Roles.PlantManager)) {
      throw new ForbiddenException('Only Site Engineer or Plant Manager can create material requests');
    }
    const seq = (await this.prisma.materialRequest.count()) + 1;
    const refNo = `MR-${String(seq).padStart(4, '0')}`;

    const normalizedItems = await this.normalizeAndEnsureItems(dto.items);

    const mr = await this.prisma.materialRequest.create({
      data: {
        refNo,
        site: dto.site.trim(),
        requester: dto.requester.trim(),
        requestSide: dto.requestSide ?? MaterialRequestSide.OPERATION,
        requesterRole: dto.requesterRole ?? (user ? normalizeRole(user.role) : null),
        purpose: dto.purpose?.trim() ?? null,
        stage: MaterialRequestStage.AwaitingPlantApproval,
        items: {
          create: normalizedItems,
        },
        approvals: user
          ? {
              create: {
                role: normalizeRole(user.role),
                action: 'Created',
                comment: dto.purpose?.trim() ?? null,
                toStage: MaterialRequestStage.AwaitingPlantApproval,
              },
            }
          : undefined,
      },
      include: this.include,
    });

    return mr;
  }

  async findAll(params?: { stage?: MaterialRequestStage; includeClosed?: boolean }) {
    await this.schemaReady;
    await this.backfillMissingSivs();
    const where: Prisma.MaterialRequestWhereInput = {};
    if (params?.stage) {
      where.stage = params.stage;
    } else if (!params?.includeClosed) {
      where.stage = { notIn: [MaterialRequestStage.Completed, MaterialRequestStage.Cancelled] };
    }

    return this.prisma.materialRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: this.include,
    });
  }

  private async backfillMissingSivs() {
    if (this.sivsBackfilled) return;
    // Skip if schema does not yet have SIV columns (older DBs)
    const hasColumns = await this.ensureSivColumns();
    if (!hasColumns) {
      this.sivsBackfilled = true;
      return;
    }
    this.sivsBackfilled = true;
    const candidates = await this.prisma.$queryRawUnsafe<
      { id: string; sivNo: string | null; sivIssuedAt: Date | null; sivIssuedBy: string | null; site: string | null }[]
    >(
      `SELECT "id","sivNo","sivIssuedAt","sivIssuedBy","site"
       FROM "MaterialRequest"
       WHERE "sivNo" IS NULL
         AND "stage" IN ('AwaitingLogistics','AwaitingProcurement','Completed')
       LIMIT 50`,
    );
    for (const mr of candidates ?? []) {
      const sivNo = this.generateSivCode();
      const issuedAt = new Date();
      const issuedBy = mr.sivIssuedBy ?? mr.site ?? 'Inventory';
      await this.prisma.$executeRawUnsafe(
        `UPDATE "MaterialRequest" SET "sivNo" = $1, "sivIssuedAt" = $2, "sivIssuedBy" = $3 WHERE "id" = $4`,
        sivNo,
        issuedAt,
        issuedBy,
        mr.id,
      );
    }
  }

  async findOne(id: string) {
    await this.schemaReady;
    await this.backfillMissingSivs();
    const mr = await this.prisma.materialRequest.findUnique({
      where: { id },
      include: this.include,
    });
    if (!mr) throw new NotFoundException('Material request not found');
    return mr;
  }

  async performAction(id: string, dto: MaterialRequestActionDto, user: AuthedUser) {
    await this.schemaReady;
    if (!user?.role) throw new ForbiddenException('Missing user role');
    const mr = await this.prisma.materialRequest.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!mr) throw new NotFoundException('Material request not found');

    switch (dto.action as MaterialRequestActionType) {
      case 'store-review':
        return this.handleStoreReview(mr.id, mr.stage, dto, user);
      case 'plant-approve':
        return this.handlePlantApproval(mr, dto.comment, user);
      case 'deputy-approve':
        return this.handleDeputyApproval(mr, dto.comment, user);
      case 'logistics-issue':
        return this.handleLogisticsIssue(mr.id, mr.stage, user, dto.comment);
      case 'initiate-pr':
        return this.handleInitiatePr(mr.id, mr.stage, user, dto.comment);
      case 'cancel':
        return this.handleCancel(mr, user, dto.comment);
      default:
        throw new BadRequestException('Unsupported action');
    }
  }

  private async handleStoreReview(
    mrId: string,
    stage: MaterialRequestStage,
    dto: MaterialRequestActionDto,
    user: AuthedUser,
  ) {
    await this.schemaReady;
    const allowedRoles = new Set<Roles>([Roles.StoreKeeper, Roles.InventoryManager]);
    if (!allowedRoles.has(normalizeRole(user.role))) {
      throw new ForbiddenException('Only Inventory/Store roles can triage material requests');
    }
    if (!dto.triageResult) {
      throw new BadRequestException('triageResult is required');
    }
    if (stage !== MaterialRequestStage.StoreReviewed) {
      throw new BadRequestException('Material request is not awaiting store review');
    }

    const mr = await this.prisma.materialRequest.findUnique({
      where: { id: mrId },
      include: { items: true },
    });
    if (!mr) throw new NotFoundException('Material request not found');

    const inventoryIds = mr.items.map((i) => i.inventoryItemId).filter((id): id is string => !!id);
    const stockMap = new Map<string, number>();
    if (inventoryIds.length) {
      const inventories = await this.prisma.inventoryItem.findMany({
        where: { id: { in: inventoryIds } },
        select: { id: true, stock: true },
      });
      inventories.forEach((inv) => stockMap.set(inv.id, inv.stock ?? 0));
    }

    if (dto.triageResult === 'OK') {
      const shortages: string[] = [];
      for (const item of mr.items) {
        if (!item.inventoryItemId) continue;
        const available = stockMap.get(item.inventoryItemId) ?? 0;
        const requested = Number(item.quantity);
        if (available < requested) {
          shortages.push(`${item.name}: available ${available}, requested ${requested}`);
        }
      }
      if (shortages.length) {
        throw new BadRequestException(
          `Insufficient stock for full issuance: ${shortages.join('; ')}. Choose PARTIAL or OUT OF STOCK.`,
        );
      }
      return this.issueFromInventory(mrId, stage, user, { ...dto, triageResult: 'OK' });
    }

    if (dto.triageResult === 'PARTIAL') {
      return this.handlePartialStoreReview(mrId, stage, user, dto);
    }

    // OUT OF STOCK -> convert entire request to PR
    await this.prService.createFromMaterialRequest(mrId, {
      actorId: user.id,
      actorRole: normalizeRole(user.role),
      comment: dto.comment,
    });

    return this.prisma.materialRequest.update({
      where: { id: mrId },
      data: {
        stage: MaterialRequestStage.AwaitingProcurement,
        triageNote: dto.comment
          ? `${dto.triageResult}: ${dto.comment}`
          : dto.triageResult,
        approvals: {
          create: {
            role: normalizeRole(user.role),
            action: 'Out of stock - converted to PR',
            comment: dto.comment ?? null,
            fromStage: stage,
            toStage: MaterialRequestStage.AwaitingProcurement,
          },
        },
      },
      include: this.include,
    });
  }

  private async handlePartialStoreReview(
    mrId: string,
    previousStage: MaterialRequestStage,
    user: AuthedUser,
    dto: MaterialRequestActionDto,
  ) {
    const result = await this.prisma.$transaction(async (tx) => {
      const mr = await tx.materialRequest.findUnique({
        where: { id: mrId },
        include: { items: true },
      });
      if (!mr) throw new NotFoundException('Material request not found');

      let payload: { id: string; quantity: number }[] | null = null;
      if (Array.isArray(dto.fulfilledItems) && dto.fulfilledItems.length) {
        payload = dto.fulfilledItems;
      } else if (Array.isArray(dto.fulfilledItemIds) && dto.fulfilledItemIds.length) {
        payload = dto.fulfilledItemIds.map((id) => {
          const mrItem = mr.items.find((item) => item.id === id);
          const requested = mrItem ? Number(mrItem.quantity) : 0;
          const quantity = Number.isFinite(requested) && requested > 0 ? requested : 1;
          return { id, quantity };
        });
      }

      if (!payload || !payload.length) {
        throw new BadRequestException('Select at least one item to issue from stock');
      }

      const fulfillMap = new Map<string, number>();
      for (const entry of payload) {
        const normalized = Number(entry.quantity);
        if (!Number.isFinite(normalized) || normalized <= 0) {
          throw new BadRequestException('Fulfilled quantity must be greater than zero');
        }
        fulfillMap.set(entry.id, normalized);
      }

      const inventoryIds = mr.items.map((i) => i.inventoryItemId).filter((id): id is string => !!id);
      const stockMap = new Map<string, number>();
      if (inventoryIds.length) {
        const inventories = await tx.inventoryItem.findMany({
          where: { id: { in: inventoryIds } },
          select: { id: true, stock: true },
        });
        inventories.forEach((inv) => stockMap.set(inv.id, inv.stock ?? 0));
      }

      const processed = new Set<string>();
      const issuedSummaryParts: string[] = [];
      let issuedAny = false;

      for (const item of mr.items) {
        const fulfillQty = fulfillMap.get(item.id);
        if (!fulfillQty) continue;
        processed.add(item.id);

        const requestedDecimal = new Prisma.Decimal(item.quantity);
        const fulfillDecimal = new Prisma.Decimal(fulfillQty);
        if (fulfillDecimal.gt(requestedDecimal)) {
          throw new BadRequestException(`Issued quantity exceeds requested amount for ${item.name}`);
        }

        const fulfillNumber = Number(fulfillDecimal);
        if (item.inventoryItemId && fulfillNumber > 0) {
          const available = stockMap.get(item.inventoryItemId) ?? 0;
          if (fulfillNumber > available) {
            throw new BadRequestException(
              `Insufficient stock for ${item.name}: available ${available}, requested ${fulfillNumber}`,
            );
          }
          const inv = await tx.inventoryItem.findUnique({
            where: { id: item.inventoryItemId },
            select: { stock: true, code: true, nameAm: true, nameEn: true, unitEn: true, unitAm: true },
          });
          const current = inv?.stock ?? 0;
          const nextStock = Math.max(0, current - Math.round(fulfillNumber));
          await tx.inventoryItem.update({
            where: { id: item.inventoryItemId },
            data: { stock: nextStock },
          });
          stockMap.set(item.inventoryItemId, nextStock);

          await tx.inventoryMovement.create({
            data: {
              item: { connect: { id: item.inventoryItemId } },
              type: 'Issue',
              department: mr.site ?? null,
              reference: mr.refNo,
              sku: inv?.code ?? null,
              name: inv?.nameEn ?? inv?.nameAm ?? item.name,
              qtyIn: null,
              qtyOut: new Prisma.Decimal(fulfillNumber),
              balance: new Prisma.Decimal(nextStock),
              status: 'Posted',
              date: new Date(),
            },
          });
        }
        if (fulfillNumber > 0) {
          issuedAny = true;
        }

        const remainder = requestedDecimal.minus(fulfillDecimal);
        if (remainder.lte(0)) {
          await tx.materialRequestItem.delete({ where: { id: item.id } });
        } else {
          await tx.materialRequestItem.update({
            where: { id: item.id },
            data: { quantity: remainder },
          });
        }

        issuedSummaryParts.push(`${item.name} (${fulfillNumber} ${item.unit})`);
      }

      if (!processed.size) {
        throw new BadRequestException('Selected items not found on material request');
      }

      const missing = payload.filter((entry) => !processed.has(entry.id));
      if (missing.length) {
        throw new BadRequestException('One or more items are invalid for this request');
      }

      const remainingCount = await tx.materialRequestItem.count({ where: { mrId } });
      const nextStage = remainingCount > 0
        ? MaterialRequestStage.AwaitingProcurement
        : MaterialRequestStage.Completed;

      const issuedSummary = issuedSummaryParts.join(', ');
      const commentParts: string[] = [];
      if (issuedSummary) commentParts.push(`Issued: ${issuedSummary}`);
      if (dto.comment?.trim()) commentParts.push(dto.comment.trim());
      const approvalComment = commentParts.length ? commentParts.join(' | ') : null;
      const triageLabel = dto.triageResult ?? 'PARTIAL';
      const triageNoteBase = approvalComment ? `${triageLabel} | ${approvalComment}` : triageLabel;
      const triageNote = remainingCount > 0 ? `${triageNoteBase} | Remaining routed to PR` : triageNoteBase;

      if (issuedAny) {
        await this.ensureMrSiv(tx, {
          id: mr.id,
          refNo: mr.refNo,
          sivNo: (mr as any).sivNo ?? null,
          sivIssuedAt: (mr as any).sivIssuedAt ?? null,
          sivIssuedBy: (mr as any).sivIssuedBy ?? null,
          site: mr.site,
        });
      }

      const updated = await tx.materialRequest.update({
        where: { id: mrId },
        data: {
          stage: nextStage,
          triageNote,
          approvals: {
            create: {
              role: normalizeRole(user.role),
              action:
                nextStage === MaterialRequestStage.Completed
                  ? 'Issued from stock (partial)'
                  : 'Issued from stock (partial) + PR pending',
              comment: approvalComment,
              fromStage: previousStage,
              toStage: nextStage,
            },
          },
        },
        include: this.include,
      });

      return { updated, remainingCount };
    });

    if (result.remainingCount > 0) {
      await this.prService.createFromMaterialRequest(mrId, {
        actorId: user.id,
        actorRole: normalizeRole(user.role),
        comment: dto.comment,
      });
      return this.prisma.materialRequest.findUnique({ where: { id: mrId }, include: this.include });
    }

    return result.updated;
  }

  private async handleInitiatePr(
    mrId: string,
    stage: MaterialRequestStage,
    user: AuthedUser,
    comment?: string,
  ) {
    await this.schemaReady;
    if (user.role !== Roles.LogisticsManager && user.role !== Roles.LogisticsOfficer) {
      throw new ForbiddenException('Only Logistics can initiate PR');
    }
    if (stage !== MaterialRequestStage.AwaitingLogistics) {
      throw new BadRequestException('Material request is not awaiting logistics');
    }

    await this.prService.createFromMaterialRequest(mrId, {
      actorId: user.id,
      actorRole: user.role,
      comment,
    });

    return this.prisma.materialRequest.update({
      where: { id: mrId },
      data: {
        stage: MaterialRequestStage.AwaitingProcurement,
        approvals: {
          create: {
            role: normalizeRole(user.role),
            action: 'Initiated Purchase Requisition',
            comment: comment ?? null,
            fromStage: stage,
            toStage: MaterialRequestStage.AwaitingProcurement,
          },
        },
      },
      include: this.include,
    });
  }

  private async issueFromInventory(
    mrId: string,
    previousStage: MaterialRequestStage,
    user: AuthedUser,
    dto: MaterialRequestActionDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const label = dto.triageResult ?? 'OK';
      const mr = await tx.materialRequest.findUnique({
        where: { id: mrId },
        include: { items: true },
      });
      if (!mr) throw new NotFoundException('Material request not found');

      for (const item of mr.items) {
        if (!item.inventoryItemId) continue;
        const qty = Number(item.quantity);
        if (!Number.isFinite(qty) || qty <= 0) continue;

        const inv = await tx.inventoryItem.findUnique({
          where: { id: item.inventoryItemId },
          select: { stock: true, code: true, nameAm: true, nameEn: true, unitEn: true, unitAm: true },
        });
        const current = inv?.stock ?? 0;
        const nextStock = Math.max(0, current - Math.round(qty));
        await tx.inventoryItem.update({
          where: { id: item.inventoryItemId },
          data: { stock: nextStock },
        });

        await tx.inventoryMovement.create({
          data: {
            item: { connect: { id: item.inventoryItemId } },
            type: 'Issue',
            department: mr.site ?? null,
            reference: mr.refNo,
            sku: inv?.code ?? null,
            name: inv?.nameEn ?? inv?.nameAm ?? item.name,
            qtyIn: null,
            qtyOut: new Prisma.Decimal(Math.round(qty)),
            balance: new Prisma.Decimal(nextStock),
            status: 'Posted',
            date: new Date(),
          },
        });
      }

      await this.ensureMrSiv(tx, {
        id: mr.id,
        refNo: mr.refNo,
        sivNo: (mr as any).sivNo ?? null,
        sivIssuedAt: (mr as any).sivIssuedAt ?? null,
        sivIssuedBy: (mr as any).sivIssuedBy ?? null,
        site: mr.site,
      });

      return tx.materialRequest.update({
        where: { id: mrId },
        data: {
          stage: MaterialRequestStage.Completed,
          triageNote: dto.comment
            ? `${label}: ${dto.comment}`
            : label,
          approvals: {
            create: {
              role: normalizeRole(user.role),
              action: 'Issued from stock',
              comment: dto.comment ?? null,
              fromStage: previousStage,
              toStage: MaterialRequestStage.Completed,
            },
          },
        },
        include: this.include,
      });
    });
  }

  private async routeAvailableForApprovals(
    mrId: string,
    previousStage: MaterialRequestStage,
    user: AuthedUser,
    dto: MaterialRequestActionDto,
  ) {
    const triageLabel = dto.triageResult ?? 'OK';
    const triageNote = dto.comment?.trim() ? `${triageLabel} | ${dto.comment.trim()}` : triageLabel;
    return this.prisma.materialRequest.update({
      where: { id: mrId },
      data: {
        stage: MaterialRequestStage.AwaitingLogistics,
        triageNote,
        approvals: {
          create: {
            role: normalizeRole(user.role),
            action: 'Store triage (OK)',
            comment: dto.comment ?? null,
            fromStage: previousStage,
            toStage: MaterialRequestStage.AwaitingLogistics,
          },
        },
      },
      include: this.include,
    });
  }

  private async handlePlantApproval(
    mr: { id: string; stage: MaterialRequestStage; requestSide?: any },
    comment: string | undefined,
    user: AuthedUser,
  ) {
    if (mr.stage !== MaterialRequestStage.AwaitingPlantApproval && mr.stage !== MaterialRequestStage.Submitted) {
      throw new BadRequestException('Material request is not awaiting plant approval');
    }
    if (user.role !== Roles.PlantManager) {
      throw new ForbiddenException('Only Plant Manager can approve this step');
    }
    if (mr.requestSide && mr.requestSide !== 'OPERATION' && mr.requestSide !== MaterialRequestSide.OPERATION) {
      throw new ForbiddenException('Plant Manager only approves Operation side');
    }
    return this.prisma.materialRequest.update({
      where: { id: mr.id },
      data: {
        stage: MaterialRequestStage.StoreReviewed,
        approvals: {
          create: {
            role: normalizeRole(user.role),
            action: 'Plant approval',
            comment: comment ?? null,
            fromStage: mr.stage,
            toStage: MaterialRequestStage.StoreReviewed,
          },
        },
      },
      include: this.include,
    });
  }

  private async handleDeputyApproval(
    mr: { id: string; stage: MaterialRequestStage; requestSide?: any },
    comment: string | undefined,
    user: AuthedUser,
  ) {
    if (mr.stage !== MaterialRequestStage.AwaitingPlantApproval && mr.stage !== MaterialRequestStage.Submitted) {
      throw new BadRequestException('Material request is not awaiting approval');
    }
    if (user.role !== Roles.DeputyCEO) {
      throw new ForbiddenException('Only Deputy CEO Service can approve this step');
    }
    if (mr.requestSide && mr.requestSide !== 'OFFICE' && mr.requestSide !== MaterialRequestSide.OFFICE) {
      throw new ForbiddenException('Deputy CEO only approves Office side');
    }
    return this.prisma.materialRequest.update({
      where: { id: mr.id },
      data: {
        stage: MaterialRequestStage.StoreReviewed,
        approvals: {
          create: {
            role: normalizeRole(user.role),
            action: 'Deputy CEO approval',
            comment: comment ?? null,
            fromStage: mr.stage,
            toStage: MaterialRequestStage.StoreReviewed,
          },
        },
      },
      include: this.include,
    });
  }

  private async handleLogisticsIssue(
    mrId: string,
    stage: MaterialRequestStage,
    user: AuthedUser,
    comment?: string,
  ) {
    const allowed = new Set<Roles>([Roles.LogisticsManager, Roles.LogisticsOfficer]);
    if (!allowed.has(normalizeRole(user.role))) {
      throw new ForbiddenException('Only Logistics can complete issuance');
    }
    if (stage !== MaterialRequestStage.AwaitingLogistics) {
      throw new BadRequestException('Material request is not awaiting logistics confirmation');
    }
    return this.issueFromInventory(mrId, stage, user, {
      action: 'logistics-issue',
      comment,
      triageResult: 'OK',
    } as MaterialRequestActionDto);
  }

  private async handleCancel(
    mr: { id: string; stage: MaterialRequestStage; requester: string },
    user: AuthedUser,
    comment?: string,
  ) {
    await this.schemaReady;
    if (!user.email || mr.requester !== user.email) {
      throw new ForbiddenException('Only the requester can cancel this request');
    }
    if (mr.stage === MaterialRequestStage.Completed || mr.stage === MaterialRequestStage.Cancelled) {
      throw new BadRequestException('Material request already closed');
    }

    const updated = await this.prisma.materialRequest.update({
      where: { id: mr.id },
      data: {
        stage: MaterialRequestStage.Cancelled,
        approvals: {
          create: {
            role: normalizeRole(user.role),
            action: 'Cancelled',
            comment: comment ?? null,
            fromStage: mr.stage,
            toStage: MaterialRequestStage.Cancelled,
          },
        },
      },
      include: this.include,
    });
    return updated;
  }

  private async ensureSchema(): Promise<void> {
    let schemaError: PrismaClientKnownRequestError | null = null;
    try {
      await this.prisma.materialRequest.count();
      const columns = await this.prisma.$queryRawUnsafe(
        `SELECT column_name FROM information_schema.columns WHERE table_name = 'MaterialRequestItem'`
      );
      const hasInventoryColumn = Array.isArray(columns) && columns.some((row: any) => row?.column_name === 'inventoryItemId');
      if (hasInventoryColumn) return;
    } catch (err) {
      if (err instanceof PrismaClientKnownRequestError && ['P2021','P2022'].includes(err.code ?? '')) {
        schemaError = err;
      } else {
        throw err;
      }
    }

    // Ensure enum exists
    await this.prisma.$executeRawUnsafe(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_type
          WHERE typname = 'MaterialRequestStage'
        ) THEN
          CREATE TYPE "MaterialRequestStage" AS ENUM (
            'Submitted','StoreReviewed','AwaitingLogistics','AwaitingPlantApproval','AwaitingProcurement','Completed','Cancelled'
          );
        END IF;
      END
      $$;
    `);
    await this.prisma.$executeRawUnsafe(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_type
          WHERE typname = 'MaterialRequestSide'
        ) THEN
          CREATE TYPE "MaterialRequestSide" AS ENUM ('OPERATION','OFFICE');
        END IF;
      END
      $$;
    `);

    // Ensure tables exist
    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "MaterialRequest" (
        "id" TEXT PRIMARY KEY,
        "refNo" TEXT NOT NULL UNIQUE,
        "site" TEXT NOT NULL,
        "requester" TEXT NOT NULL,
        "requestSide" "MaterialRequestSide" NOT NULL DEFAULT 'OPERATION',
        "requesterRole" "Roles",
        "purpose" TEXT,
        "stage" "MaterialRequestStage" NOT NULL DEFAULT 'Submitted',
        "sivNo" TEXT,
        "sivIssuedAt" TIMESTAMP(3),
        "sivIssuedBy" TEXT,
        "triageNote" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "MaterialRequestItem" (
        "id" TEXT PRIMARY KEY,
        "mrId" TEXT NOT NULL REFERENCES "MaterialRequest"("id") ON DELETE CASCADE,
        "inventoryItemId" TEXT,
        "name" TEXT NOT NULL,
        "quantity" DECIMAL(18,3) NOT NULL,
        "unit" TEXT NOT NULL,
        "note" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "MaterialRequestItem_inventoryItemId_fkey" FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE SET NULL ON UPDATE CASCADE
      );
    `);

    await this.prisma.$executeRawUnsafe(`
      ALTER TABLE "MaterialRequestItem" ADD COLUMN IF NOT EXISTS "inventoryItemId" TEXT;
    `);

    await this.prisma.$executeRawUnsafe(`
      ALTER TABLE "MaterialRequest" ADD COLUMN IF NOT EXISTS "sivNo" TEXT;
    `);
    await this.prisma.$executeRawUnsafe(`
      ALTER TABLE "MaterialRequest" ADD COLUMN IF NOT EXISTS "sivIssuedAt" TIMESTAMP(3);
    `);
    await this.prisma.$executeRawUnsafe(`
      ALTER TABLE "MaterialRequest" ADD COLUMN IF NOT EXISTS "sivIssuedBy" TEXT;
    `);
    await this.prisma.$executeRawUnsafe(`
      ALTER TABLE "MaterialRequest" ADD COLUMN IF NOT EXISTS "requestSide" "MaterialRequestSide" NOT NULL DEFAULT 'OPERATION';
    `);

    await this.prisma.$executeRawUnsafe(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.table_constraints
          WHERE constraint_name = 'MaterialRequestItem_inventoryItemId_fkey'
        ) THEN
          ALTER TABLE "MaterialRequestItem"
            ADD CONSTRAINT "MaterialRequestItem_inventoryItemId_fkey"
            FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
        END IF;
      END
      $$;
    `);

    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "MaterialRequestApproval" (
        "id" TEXT PRIMARY KEY,
        "mrId" TEXT NOT NULL REFERENCES "MaterialRequest"("id") ON DELETE CASCADE,
        "role" "Roles" NOT NULL,
        "action" TEXT NOT NULL,
        "comment" TEXT,
        "fromStage" "MaterialRequestStage",
        "toStage" "MaterialRequestStage" NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await this.prisma.$executeRawUnsafe(`
      ALTER TABLE "PurchaseRequisition" ADD COLUMN IF NOT EXISTS "mrId" TEXT;
    `);

    await this.prisma.$executeRawUnsafe(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.table_constraints
          WHERE constraint_name = 'PurchaseRequisition_mrId_fkey'
        ) THEN
          ALTER TABLE "PurchaseRequisition"
            ADD CONSTRAINT "PurchaseRequisition_mrId_fkey"
            FOREIGN KEY ("mrId") REFERENCES "MaterialRequest"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
        END IF;
      END
      $$;
    `);

    await this.prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "MaterialRequestItem_mrId_idx" ON "MaterialRequestItem"("mrId");`);
    await this.prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "MaterialRequestItem_inventory_idx" ON "MaterialRequestItem"("inventoryItemId");`);
    await this.prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "MaterialRequestApproval_mrId_idx" ON "MaterialRequestApproval"("mrId");`);
  }
}
