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
import { UpdateMaterialRequestDto } from './dto/update-material-request.dto';
import { MaterialRequestStage, Prisma, Roles } from '@prisma/client';
import { PrService } from '../pr/pr.service';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';

type AuthedUser = { id: string; role: Roles | 'SiteEngineer'; site?: string };

function normalizeRole(role: Roles | 'SiteEngineer'): Roles {
  return role === 'SiteEngineer' ? Roles.Operations : role;
}

@Injectable()
export class MaterialRequestService {
  private readonly schemaReady: Promise<void>;

  constructor(private prisma: PrismaService, private prService: PrService) {
    this.schemaReady = this.ensureSchema();
  }

  private async backfillMissingSivs() {
    if (this.sivsBackfilled) return;
    const columns = await this.prisma.$queryRawUnsafe<Array<{ column_name: string }>>(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'MaterialRequest'`,
    );
    const names = new Set((columns ?? []).map((c) => c.column_name));
    if (!names.has('sivNo') || !names.has('sivIssuedAt') || !names.has('sivIssuedBy')) {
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

  private readonly include = {
    items: {
      orderBy: { createdAt: 'asc' as const },
      include: {
        inventoryItem: {
          select: {
            id: true,
            code: true,
            nameAm: true,
            nameEn: true,
            unitEn: true,
            unitAm: true,
            status: true,
            isNew: true,
          },
        },
      },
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
    // use raw to avoid older prisma types lacking siv fields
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

    const mr = await this.prisma.materialRequest.create({
      data: {
        refNo,
        site: dto.site.trim(),
        requester: dto.requester.trim(),
        requesterRole: dto.requesterRole ?? (user ? normalizeRole(user.role) : null),
        purpose: dto.purpose?.trim() ?? null,
        stage: MaterialRequestStage.AwaitingPlantApproval,
        items: {
          create: dto.items.map((item) => ({
            name: item.name.trim(),
            quantity: new Prisma.Decimal(item.quantity),
            unit: item.unit.trim(),
            note: item.note?.trim() ?? null,
            inventoryItemId: item.inventoryItemId ?? null,
          })),
        },
        approvals: user
          ? {
              create: {
                role: normalizeRole(user.role),
                action: 'Created',
                comment: dto.purpose?.trim() ?? null,
                toStage: MaterialRequestStage.Submitted,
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

  async update(id: string, dto: UpdateMaterialRequestDto, user: AuthedUser) {
    await this.schemaReady;
    if (!user?.role || user.role !== Roles.PlantManager) {
      throw new ForbiddenException('Only plant managers can edit material requests');
    }
    const mr = await this.prisma.materialRequest.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!mr) throw new NotFoundException('Material request not found');

    const editableStages = new Set<MaterialRequestStage>([
      MaterialRequestStage.Submitted,
      MaterialRequestStage.StoreReviewed,
    ]);
    if (!editableStages.has(mr.stage)) {
      throw new BadRequestException('Material request cannot be edited at this stage');
    }

    const site = dto.site?.trim();
    const requester = dto.requester?.trim();
    if (!site) throw new BadRequestException('Site is required');
    if (!requester) throw new BadRequestException('Requester is required');
    if (!Array.isArray(dto.items) || dto.items.length === 0) {
      throw new BadRequestException('At least one item is required');
    }

    const normalizedItems = dto.items.map((item, idx) => {
      const name = item.name?.trim();
      const unit = item.unit?.trim();
      const quantity = Number(item.quantity);
      if (!name) {
        throw new BadRequestException(`Item ${idx + 1} is missing a name`);
      }
      if (!unit) {
        throw new BadRequestException(`Item ${idx + 1} is missing a unit`);
      }
      if (!Number.isFinite(quantity) || quantity <= 0) {
        throw new BadRequestException(`Item ${idx + 1} quantity must be greater than zero`);
      }
      return {
        id: item.id ?? null,
        name,
        unit,
        quantity,
        note: item.note?.trim() || null,
        inventoryItemId: item.inventoryItemId || null,
      };
    });

    const inventoryIds = Array.from(
      new Set(normalizedItems.map((it) => it.inventoryItemId).filter((id): id is string => !!id)),
    );
    if (inventoryIds.length) {
      const found = await this.prisma.inventoryItem.findMany({
        where: { id: { in: inventoryIds } },
        select: { id: true },
      });
      if (found.length !== inventoryIds.length) {
        throw new BadRequestException('One or more selected inventory items are invalid');
      }
    }

    const existingIds = new Set(mr.items.map((it) => it.id));
    const updates = normalizedItems.filter((it) => it.id && existingIds.has(it.id));
    const creates = normalizedItems.filter((it) => !it.id);
    const deleteIds = mr.items
      .filter((it) => !normalizedItems.some((incoming) => incoming.id === it.id))
      .map((it) => it.id);

    if (updates.length + creates.length === 0) {
      throw new BadRequestException('No changes detected for items');
    }

    const updated = await this.prisma.materialRequest.update({
      where: { id },
      data: {
        site,
        requester,
        purpose: dto.purpose?.trim() || null,
        items: {
          deleteMany: deleteIds.length ? { id: { in: deleteIds } } : undefined,
          update: updates.map((it) => ({
            where: { id: it.id! },
            data: {
              name: it.name,
              unit: it.unit,
              quantity: new Prisma.Decimal(it.quantity),
              note: it.note,
              inventoryItemId: it.inventoryItemId,
            },
          })),
          create: creates.map((it) => ({
            name: it.name,
            unit: it.unit,
            quantity: new Prisma.Decimal(it.quantity),
            note: it.note,
            inventoryItemId: it.inventoryItemId,
          })),
        },
        approvals: {
          create: {
            role: normalizeRole(user.role),
            action: 'Edited',
            comment: null,
            fromStage: mr.stage,
            toStage: mr.stage,
          },
        },
      },
      include: this.include,
    });
    return updated;
  }

  async performAction(id: string, dto: MaterialRequestActionDto, user: AuthedUser) {
    await this.schemaReady;
    if (!user?.role) throw new ForbiddenException('Missing user role');
    const mr = await this.prisma.materialRequest.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!mr) throw new NotFoundException('Material request not found');

    const action = dto.action as MaterialRequestActionType | undefined;
    const looksLikeEdit =
      !action &&
      dto &&
      typeof dto === 'object' &&
      typeof (dto as any).site === 'string' &&
      Array.isArray((dto as any).items);

    switch (action) {
      case 'store-review':
        return this.handleStoreReview(mr.id, mr.stage, dto, user);
      case 'edit':
        return this.update(id, dto as any as UpdateMaterialRequestDto, user);
      case 'plant-approve':
        return this.handlePlantApproval(mr.id, mr.stage, user, dto.comment);
      case 'logistics-issue':
        return this.handleLogisticsIssue(mr.id, mr.stage, user, dto.comment);
      case 'initiate-pr':
        return this.handleInitiatePr(mr.id, mr.stage, user, dto.comment);
      case 'cancel':
        return this.handleCancel(mr.id, mr.stage, user, dto.comment);
      default:
        if (looksLikeEdit) {
          return this.update(id, dto as any as UpdateMaterialRequestDto, user);
        }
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
    const allowedRoles = new Set<Roles>([
      Roles.StoreKeeper,
      Roles.LogisticsManager,
      Roles.LogisticsOfficer,
      Roles.PlantManager,
      Roles.InventoryManager,
    ]);
    if (!allowedRoles.has(normalizeRole(user.role))) {
      throw new ForbiddenException('Only store or inventory roles can triage material requests');
    }
    if (!dto.triageResult) {
      throw new BadRequestException('triageResult is required');
    }
    if (stage !== MaterialRequestStage.StoreReviewed) {
      throw new BadRequestException('Material request is not awaiting store review');
    }

    if (dto.triageResult === 'OK') {
      return this.routeAvailableForApprovals(mrId, stage, user, dto);
    }

    if (dto.triageResult === 'PARTIAL') {
      return this.handlePartialStoreReview(mrId, stage, user, dto);
    }

    const updated = await this.prisma.materialRequest.update({
      where: { id: mrId },
      data: {
        stage: MaterialRequestStage.StoreReviewed,
        triageNote: dto.comment
          ? `${dto.triageResult}: ${dto.comment}`
          : dto.triageResult,
        approvals: {
          create: {
            role: normalizeRole(user.role),
            action: `Store triage (${dto.triageResult})`,
            comment: dto.comment ?? null,
            fromStage: stage,
            toStage: MaterialRequestStage.AwaitingLogistics,
          },
        },
      },
      include: this.include,
    });

    return updated;
  }

  private async handlePartialStoreReview(
    mrId: string,
    previousStage: MaterialRequestStage,
    user: AuthedUser,
    dto: MaterialRequestActionDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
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

      const processed = new Set<string>();
      const issuedSummaryParts: string[] = [];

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
        ? MaterialRequestStage.AwaitingLogistics
        : MaterialRequestStage.Completed;

      const issuedSummary = issuedSummaryParts.join(', ');
      const commentParts: string[] = [];
      if (issuedSummary) commentParts.push(`Issued: ${issuedSummary}`);
      if (dto.comment?.trim()) commentParts.push(dto.comment.trim());
      const approvalComment = commentParts.length ? commentParts.join(' | ') : null;
      const triageLabel = dto.triageResult ?? 'PARTIAL';
      const triageNote = approvalComment ? `${triageLabel} | ${approvalComment}` : triageLabel;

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
          stage: nextStage,
          triageNote,
          approvals: {
            create: {
              role: normalizeRole(user.role),
              action:
                nextStage === MaterialRequestStage.Completed
                  ? 'Issued from stock (partial)'
                  : 'Store triage (PARTIAL)',
              comment: approvalComment,
              fromStage: previousStage,
              toStage: nextStage,
            },
          },
        },
        include: this.include,
      });
    });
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
        stage: MaterialRequestStage.AwaitingPlantApproval,
        triageNote,
        approvals: {
          create: {
            role: normalizeRole(user.role),
            action: 'Store triage (OK)',
            comment: dto.comment ?? null,
            fromStage: previousStage,
            toStage: MaterialRequestStage.AwaitingPlantApproval,
          },
        },
      },
      include: this.include,
    });
  }

  private async handlePlantApproval(
    mrId: string,
    stage: MaterialRequestStage,
    user: AuthedUser,
    comment?: string,
  ) {
    if (stage !== MaterialRequestStage.AwaitingPlantApproval) {
      throw new BadRequestException('Material request is not awaiting plant approval');
    }
    if (user.role !== Roles.PlantManager) {
      throw new ForbiddenException('Only Plant Manager can approve this step');
    }
    return this.prisma.materialRequest.update({
      where: { id: mrId },
      data: {
        stage: MaterialRequestStage.StoreReviewed,
        approvals: {
          create: {
            role: normalizeRole(user.role),
            action: 'Plant approval',
            comment: comment ?? null,
            fromStage: stage,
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
    mrId: string,
    stage: MaterialRequestStage,
    user: AuthedUser,
    comment?: string,
  ) {
    await this.schemaReady;
    const mr = await this.prisma.materialRequest.findUnique({ where: { id: mrId } });
    if (!mr) throw new NotFoundException('Material request not found');
    const requesterEmail = (user as any)?.email ?? null;
    const isRequester = requesterEmail && requesterEmail === mr.requester;
    if (!isRequester) {
      throw new ForbiddenException('Only the requester can cancel this request');
    }
    if (stage === MaterialRequestStage.Completed || stage === MaterialRequestStage.Cancelled) {
      throw new BadRequestException('Material request already closed');
    }

    const updated = await this.prisma.materialRequest.update({
      where: { id: mrId },
      data: {
        stage: MaterialRequestStage.Cancelled,
        approvals: {
          create: {
            role: normalizeRole(user.role),
            action: 'Cancelled',
            comment: comment ?? null,
            fromStage: stage,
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
        `SELECT table_name, column_name FROM information_schema.columns WHERE table_name IN ('MaterialRequestItem','InventoryItem')`
      );
      const hasInventoryColumn =
        Array.isArray(columns) &&
        columns.some((row: any) => row?.table_name === 'MaterialRequestItem' && row?.column_name === 'inventoryItemId');
      const hasItemStatus =
        Array.isArray(columns) &&
        columns.some((row: any) => row?.table_name === 'InventoryItem' && row?.column_name === 'status');
      const hasItemIsNew =
        Array.isArray(columns) &&
        columns.some((row: any) => row?.table_name === 'InventoryItem' && row?.column_name === 'isNew');

      if (hasInventoryColumn && hasItemStatus && hasItemIsNew) return;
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

    // Ensure tables exist
    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "MaterialRequest" (
        "id" TEXT PRIMARY KEY,
        "refNo" TEXT NOT NULL UNIQUE,
        "site" TEXT NOT NULL,
        "requester" TEXT NOT NULL,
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
      ALTER TABLE "InventoryItem" ADD COLUMN IF NOT EXISTS "status" TEXT;
    `);
    await this.prisma.$executeRawUnsafe(`
      ALTER TABLE "InventoryItem" ADD COLUMN IF NOT EXISTS "isNew" BOOLEAN NOT NULL DEFAULT FALSE;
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
