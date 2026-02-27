// src/pr/pr.service.ts
import {
  Injectable,
  INestApplication,
  NotFoundException,
  ForbiddenException,
  OnModuleInit,
  BadRequestException,
} from '@nestjs/common';
import type { Express } from 'express';
import { PrismaService } from '../prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreatePrDto } from './dto/create-pr.dto';
import { UpdatePrLinesDto, UpdatePrLineDto } from './dto/update-pr-lines.dto';
import { join, extname } from 'path';
import { promises as fsp } from 'fs';
import { randomUUID } from 'crypto';
import { NextRole, StageRole } from './workflow';
import {
  Prisma,
  MaterialRequestStage,
  PRStage,
  Roles,
  PurchaseRequisition,
  PRLine,
  PRWorkflow,
  Vendor,
} from '@prisma/client';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';

const INVENTORY_ITEM_SELECT = {
  id: true,
  code: true,
  nameAm: true,
  nameEn: true,
};

@Injectable()
export class PrService {
  private readonly schemaReady: Promise<void>;
  constructor(private prisma: PrismaService, private notifications: NotificationsService) {
    this.schemaReady = this.ensureSchema();
  }

  private roundToTwo(value: number) {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  private roundToThree(value: number) {
    return Math.round((value + Number.EPSILON) * 1000) / 1000;
  }

  private toNumber(value: Prisma.Decimal | number | string | null | undefined): number | null {
    if (value === null || value === undefined) return null;
    if (value instanceof Prisma.Decimal) return value.toNumber();
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
  }

  private serializePurchaseRequisition<
    T extends {
      lines?: any[];
      estSubtotal?: any;
      actSubtotal?: any;
      sivNo?: string | null;
      grnNo?: string | null;
      paymentSlips?: any[];
    }
  >(pr: T): T {
    if (!pr) return pr;
    const lines = Array.isArray(pr.lines)
      ? pr.lines.map((line) => {
          const inventoryItem = line.inventoryItem
            ? {
                id: line.inventoryItem.id,
                code: line.inventoryItem.code ?? null,
                nameAm: line.inventoryItem.nameAm ?? null,
                nameEn: line.inventoryItem.nameEn ?? null,
              }
            : null;
          return {
            ...line,
            quantity: this.toNumber(line.quantity),
            estimatedUnitPrice: this.toNumber(line.estimatedUnitPrice),
            estimatedTotalPrice: this.toNumber(line.estimatedTotalPrice),
            actualUnitPrice: this.toNumber(line.actualUnitPrice),
            actualTotalPrice: this.toNumber(line.actualTotalPrice),
            inventoryItemId: line.inventoryItemId ?? null,
            inventoryItem,
          };
        })
      : pr.lines;

    const result: any = {
      ...pr,
      estSubtotal: this.toNumber(pr.estSubtotal),
      actSubtotal: this.toNumber(pr.actSubtotal),
      lines,
    };
    if (Array.isArray((pr as any).paymentSlips)) {
      result.paymentSlips = (pr as any).paymentSlips.map((slip: any) => ({
        ...slip,
        vendor: slip.vendor ? { id: slip.vendor.id, name: slip.vendor.name } : null,
      }));
    }
    result.workflow = (pr as any).workflow ?? 'STANDARD';
    result.sivNo = ('sivNo' in pr ? pr.sivNo ?? null : null);
    result.sivIssuedAt = ('sivIssuedAt' in pr ? pr.sivIssuedAt ?? null : null);
    result.sivIssuedBy = ('sivIssuedBy' in pr ? pr.sivIssuedBy ?? null : null);
    result.grnNo = ('grnNo' in pr ? pr.grnNo ?? null : null);
    result.grnIssuedAt = ('grnIssuedAt' in pr ? pr.grnIssuedAt ?? null : null);
    result.grnIssuedBy = ('grnIssuedBy' in pr ? pr.grnIssuedBy ?? null : null);
    return result;
  }

  async create(dto: CreatePrDto, actor?: { id?: string; role?: Roles }) {
    await this.schemaReady;
    const estSubtotal = dto.lines.reduce(
      (s, l) => s + (l.quantity || 0) * (l.estimatedUnitPrice || 0),
      0,
    );
    const actSubtotal = dto.lines.reduce(
      (s, l) => s + (l.quantity || 0) * (l.actualUnitPrice || 0),
      0,
    );
    const workflow: PRWorkflow =
      actor?.role === Roles.OfficeManager ? PRWorkflow.OFFICE : PRWorkflow.STANDARD;
    let initialStage: PRStage;
    if (actor?.role === Roles.InventoryManager) {
      initialStage = 'LogisticsOfficer';
    } else if (actor?.role === Roles.OfficeManager) {
      initialStage = 'OfficeProcurement';
    } else {
      initialStage = 'Draft';
    }

    const prDate = dto.prDate ? new Date(dto.prDate) : new Date();
    if (Number.isNaN(prDate.getTime())) {
      throw new BadRequestException('Invalid PR date');
    }

    const createdById =
      actor?.id && actor?.role
        ? await this.ensureActorUser({ id: actor.id, role: actor.role })
        : null;

    const created = await this.prisma.$transaction(async (tx) => {
      const refNo = dto.refNo?.trim() || (await this.generateNextRef(prDate, tx));
      return tx.purchaseRequisition.create({
        data: {
          refNo,
          prDate,
          purpose: dto.purpose.trim(),
          stage: initialStage,
          workflow,
          createdById,
          estSubtotal,
          actSubtotal,
          lines: {
            create: dto.lines.map((l) => ({
              itemType: l.itemType.trim(),
              unit: l.unit.trim(),
              quantity: l.quantity,
              estimatedUnitPrice: l.estimatedUnitPrice ?? null,
              estimatedTotalPrice: l.estimatedUnitPrice
                ? l.estimatedUnitPrice * l.quantity
                : null,
              actualUnitPrice: l.actualUnitPrice ?? null,
              actualTotalPrice: l.actualUnitPrice
                ? l.actualUnitPrice * l.quantity
                : null,
              note: l.note ?? null,
              inventoryItemId: l.inventoryItemId ?? null,
            })),
          },
        },
        include: { lines: { include: { inventoryItem: { select: INVENTORY_ITEM_SELECT } } } },
      });
    });
    return this.serializePurchaseRequisition(created);
  }

  async previewNextReference(dateIso?: string) {
    await this.schemaReady;
    const target = dateIso ? new Date(dateIso) : new Date();
    if (Number.isNaN(target.getTime())) {
      throw new BadRequestException('Invalid date');
    }
    const refNo = await this.generateNextRef(target);
    return { refNo };
  }

  async createFromMaterialRequest(
    mrId: string,
    opts: { actorId: string; actorRole: Roles; comment?: string },
  ) {
    await this.schemaReady;
    const mr = await this.prisma.materialRequest.findUnique({
      where: { id: mrId },
      include: { items: true },
    });
    if (!mr) throw new NotFoundException('Material request not found');
    if (mr.stage !== MaterialRequestStage.AwaitingLogistics) {
      throw new BadRequestException('Material request is not ready for PR initiation');
    }

    const seq = (await this.prisma.purchaseRequisition.count()) + 1;
    const refNo = `PR-${String(seq).padStart(4, '0')}`;

    const actorId = await this.ensureActorUser({ id: opts.actorId, role: opts.actorRole });

    const created = await this.prisma.purchaseRequisition.create({
      data: {
        refNo,
        prDate: new Date(),
        purpose: mr.purpose ?? `Generated from ${mr.refNo}`,
        mrId: mr.id,
        stage: 'LogisticsOfficer',
        workflow: PRWorkflow.STANDARD,
        createdById: actorId,
        lines: {
          create: mr.items.map((item) => ({
            itemType: item.name,
            unit: item.unit,
            quantity: item.quantity,
            estimatedUnitPrice: null,
            estimatedTotalPrice: null,
            actualUnitPrice: null,
            actualTotalPrice: null,
            note: item.note ?? null,
            inventoryItemId: item.inventoryItemId ?? null,
          })),
        },
      },
    });

    const comment = opts.comment ?? `Initiated from ${mr.refNo}`;
    return this.advance(created.id, { id: opts.actorId, role: opts.actorRole }, { action: 'approve', comment });
  }

  async updateLines(
    prId: string,
    user: { id: string; role: Roles },
    dto: UpdatePrLinesDto,
  ) {
    await this.schemaReady;
    const allowedRoles: Roles[] = [
      Roles.LogisticsManager,
      Roles.LogisticsOfficer,
      Roles.FieldProcurement,
      Roles.FinanceBudget,
      Roles.FinancePayment,
      Roles.OfficeManager,
    ];
    if (!allowedRoles.includes(user.role)) {
      throw new ForbiddenException('Not authorized to update PR lines');
    }

    const hasLineUpdates = Array.isArray(dto.lines) && dto.lines.length > 0;
    const hasAdditions = Array.isArray(dto.addLines) && dto.addLines.length > 0;
    const hasRemovals = Array.isArray(dto.removeLineIds) && dto.removeLineIds.length > 0;

    if (!hasLineUpdates && !hasAdditions && !hasRemovals) {
      throw new BadRequestException('No line updates provided');
    }

    const pr = await this.prisma.purchaseRequisition.findUnique({
      where: { id: prId },
      include: { lines: { include: { inventoryItem: { select: INVENTORY_ITEM_SELECT } } } },
    });
    if (!pr) throw new NotFoundException('PR not found');

    const stageByRole: Partial<Record<Roles, PRStage | PRStage[]>> = {
      [Roles.LogisticsManager]: ['LogisticsOfficer', 'LogisticsManager'],
      [Roles.LogisticsOfficer]: ['LogisticsOfficer', 'LogisticsManager'],
      [Roles.FieldProcurement]: 'FieldProcurement',
      [Roles.FinancePayment]: 'FinanceAdminReview',
      [Roles.FinanceBudget]: 'FinancePayment',
      [Roles.OfficeManager]: 'OfficeProcurement',
    };
    const expectedStage = stageByRole[user.role];
    if (expectedStage) {
      const permitted = Array.isArray(expectedStage) ? expectedStage : [expectedStage];
      if (!permitted.includes(pr.stage as PRStage)) {
        throw new BadRequestException(`Updates are only allowed while PR is at ${permitted.join(', ')} stage`);
      }
    }

    const canEditStructure =
      user.role === Roles.LogisticsManager || user.role === Roles.LogisticsOfficer;

    const updateMap: Map<string, UpdatePrLineDto> = hasLineUpdates
      ? new Map(dto.lines!.map((line) => [line.id, line]))
      : new Map();
    if (hasLineUpdates) {
      const missing = dto.lines!.find(
        (line) => !pr.lines.some((existing) => existing.id === line.id),
      );
      if (missing) {
        throw new BadRequestException(`Line ${missing.id} does not belong to this purchase requisition`);
      }
    }

    if (hasRemovals) {
      if (!canEditStructure) {
        throw new BadRequestException('Only Logistics can remove PR lines');
      }
      const orphanRemoval = dto.removeLineIds!.find(
        (lineId) => !pr.lines.some((existing) => existing.id === lineId),
      );
      if (orphanRemoval) {
        throw new BadRequestException(`Line ${orphanRemoval} does not belong to this purchase requisition`);
      }
    }

    const updated = await this.prisma.$transaction(
      async (tx) => {
        const lineDelegate =
          (tx as any).prLine ??
          (tx as any).pRLine ??
          (() => {
            throw new Error('PRLine delegate not available');
          })();

      if (hasLineUpdates) {
        for (const line of pr.lines) {
          const patch = updateMap.get(line.id);
          if (!patch) continue;

          const data: Prisma.PRLineUpdateInput = {};
          let quantityDecimal = new Prisma.Decimal(line.quantity);
          let quantityNumber = this.toNumber(line.quantity) ?? 0;
          const canEditEstimated =
            user.role === Roles.LogisticsManager || user.role === Roles.OfficeManager;
          let estimatedUnitPatched = false;
          let estimatedTotalPatched = false;
          let quantityChanged = false;

          if (Object.prototype.hasOwnProperty.call(patch, 'quantity')) {
            if (!canEditStructure) {
              delete (patch as any).quantity;
            } else {
              const next =
                patch.quantity == null ? null : this.roundToThree(Number(patch.quantity));
              if (next == null || next <= 0) {
                throw new BadRequestException('Quantity must be greater than zero');
              }
              quantityNumber = next;
              quantityDecimal = new Prisma.Decimal(next);
              data.quantity = quantityDecimal;
              quantityChanged = true;
            }
          }

          if (Object.prototype.hasOwnProperty.call(patch, 'itemType')) {
            if (!canEditStructure) {
              delete (patch as any).itemType;
            } else {
              const name = (patch.itemType ?? '').trim();
              if (!name) throw new BadRequestException('Item description is required');
              data.itemType = name;
            }
          }

          if (Object.prototype.hasOwnProperty.call(patch, 'unit')) {
            if (!canEditStructure) {
              delete (patch as any).unit;
            } else {
              const unit = (patch.unit ?? '').trim();
              if (!unit) throw new BadRequestException('Unit is required');
              data.unit = unit;
            }
          }

          if (Object.prototype.hasOwnProperty.call(patch, 'estimatedUnitPrice')) {
          if (!canEditEstimated) {
            // Ignore estimated fields when updated by roles that are not allowed
            delete (patch as any).estimatedUnitPrice;
          } else {
            const val =
              patch.estimatedUnitPrice == null
                ? null
                : new Prisma.Decimal(this.roundToTwo(patch.estimatedUnitPrice));
            data.estimatedUnitPrice = val;
            if (!Object.prototype.hasOwnProperty.call(patch, 'estimatedTotalPrice')) {
              const valNumber = val ? this.toNumber(val) : null;
              const computed =
                valNumber == null ? null : this.roundToTwo((quantityNumber || 0) * valNumber);
              data.estimatedTotalPrice = computed == null ? null : new Prisma.Decimal(computed);
            }
            estimatedUnitPatched = true;
          }
        }

          if (Object.prototype.hasOwnProperty.call(patch, 'estimatedTotalPrice')) {
          if (!canEditEstimated) {
            delete (patch as any).estimatedTotalPrice;
          } else {
            const val =
              patch.estimatedTotalPrice == null
                ? null
                : new Prisma.Decimal(this.roundToTwo(patch.estimatedTotalPrice));
            data.estimatedTotalPrice = val;
            estimatedTotalPatched = true;
          }
          }

        if (Object.prototype.hasOwnProperty.call(patch, 'inventoryItemId')) {
          if (!canEditStructure) {
            delete (patch as any).inventoryItemId;
          } else if (patch.inventoryItemId) {
            data.inventoryItem = { connect: { id: patch.inventoryItemId } };
          } else {
            data.inventoryItem = { disconnect: true };
          }
        }

          if (Object.prototype.hasOwnProperty.call(patch, 'actualUnitPrice')) {
          const val =
            patch.actualUnitPrice == null
              ? null
              : new Prisma.Decimal(this.roundToTwo(patch.actualUnitPrice));
          data.actualUnitPrice = val;
          if (!Object.prototype.hasOwnProperty.call(patch, 'actualTotalPrice')) {
            const valNumber = val ? this.toNumber(val) : null;
            const computed =
              valNumber == null ? null : this.roundToTwo((quantityNumber || 0) * valNumber);
            data.actualTotalPrice = computed == null ? null : new Prisma.Decimal(computed);
          }
          }

          if (Object.prototype.hasOwnProperty.call(patch, 'actualTotalPrice')) {
          const val =
            patch.actualTotalPrice == null
              ? null
              : new Prisma.Decimal(this.roundToTwo(patch.actualTotalPrice));
          data.actualTotalPrice = val;
          }

          if (Object.prototype.hasOwnProperty.call(patch, 'note')) {
            let val = patch.note;
            let metaForVendor: ReturnType<typeof this.parseLineNote> | null = null;
            if (val && user.role !== Roles.LogisticsManager) {
              const currentMeta = this.parseLineNote(line.note);
              const incoming = this.parseLineNote(val);
              incoming.condition = currentMeta.condition;
              val = this.serializeLineNote(incoming);
            }
            if (val) {
              metaForVendor = this.parseLineNote(val);
              if (
                metaForVendor.vendor?.trim() ||
                metaForVendor.vendorId?.trim() ||
                metaForVendor.vendorBank?.trim() ||
                metaForVendor.vendorAccount?.trim()
              ) {
                const vendorRecord = await this.ensureLineVendor(tx, metaForVendor);
                if (vendorRecord) {
                  metaForVendor.vendorId = vendorRecord.id;
                  metaForVendor.vendor = vendorRecord.name;
                  val = this.serializeLineNote(metaForVendor);
                }
              }
            }
            data.note = val === null ? null : val ?? null;
          }

          if (!estimatedUnitPatched && line.estimatedUnitPrice != null) {
            data.estimatedUnitPrice = line.estimatedUnitPrice;
          }
          if (!estimatedTotalPatched && line.estimatedTotalPrice != null) {
            data.estimatedTotalPrice = line.estimatedTotalPrice;
          }

          if (
            quantityChanged &&
            canEditEstimated &&
            !Object.prototype.hasOwnProperty.call(patch, 'estimatedTotalPrice')
          ) {
            const sourceUnit =
              (data.estimatedUnitPrice as Prisma.Decimal | undefined) ?? line.estimatedUnitPrice;
            const sourceUnitNumber = this.toNumber(sourceUnit ?? null);
            if (sourceUnitNumber != null) {
              const computed = this.roundToTwo((quantityNumber || 0) * sourceUnitNumber);
              data.estimatedTotalPrice = new Prisma.Decimal(computed);
            }
          }

          if (Object.keys(data).length === 0) continue;

          await lineDelegate.update({
            where: { id: line.id },
            data,
          });
        }
      }

      if (hasRemovals && dto.removeLineIds) {
        await lineDelegate.deleteMany({
          where: {
            id: { in: dto.removeLineIds },
            prId: pr.id,
          },
        });
      }

      if (hasAdditions && dto.addLines) {
        if (!canEditStructure) {
          throw new BadRequestException('Only Logistics can add PR lines');
        }
        for (const line of dto.addLines) {
          const name = line.itemType?.trim() || 'Item';
          const unit = line.unit?.trim() || 'pcs';
          const qtyValue = this.roundToThree(Number(line.quantity) || 1);
          const estUnit =
            line.estimatedUnitPrice == null
              ? null
              : new Prisma.Decimal(this.roundToTwo(line.estimatedUnitPrice));
          let estTotal =
            line.estimatedTotalPrice == null
              ? null
              : new Prisma.Decimal(this.roundToTwo(line.estimatedTotalPrice));
          if (estTotal == null && estUnit != null) {
            const estUnitNumber = this.toNumber(estUnit);
            if (estUnitNumber != null) {
              estTotal = new Prisma.Decimal(this.roundToTwo(qtyValue * estUnitNumber));
            }
          }
          await lineDelegate.create({
            data: {
              pr: { connect: { id: pr.id } },
              itemType: name,
              unit,
              quantity: new Prisma.Decimal(qtyValue),
              estimatedUnitPrice: estUnit,
              estimatedTotalPrice: estTotal,
              actualUnitPrice: null,
              actualTotalPrice: null,
              note: line.note?.trim() ? line.note.trim() : null,
              ...(line.inventoryItemId
                ? { inventoryItem: { connect: { id: line.inventoryItemId } } }
                : {}),
            },
          });
        }
      }

    const refreshed = await tx.purchaseRequisition.findUnique({
      where: { id: pr.id },
      include: { lines: { include: { inventoryItem: { select: INVENTORY_ITEM_SELECT } } } },
    });
    if (!refreshed) throw new NotFoundException('PR not found after update');

      const estSubtotal = refreshed.lines.reduce(
        (sum, line) => sum + Number(line.estimatedTotalPrice ?? 0),
        0,
      );
      const actSubtotal = refreshed.lines.reduce(
        (sum, line) => sum + Number(line.actualTotalPrice ?? 0),
        0,
      );
      const hasEst = refreshed.lines.some((line) => line.estimatedTotalPrice != null);
      const hasAct = refreshed.lines.some((line) => line.actualTotalPrice != null);

    return tx.purchaseRequisition.update({
      where: { id: pr.id },
      data: {
        estSubtotal: hasEst ? new Prisma.Decimal(estSubtotal) : null,
        actSubtotal: hasAct ? new Prisma.Decimal(actSubtotal) : null,
        updatedAt: new Date(),
      },
      include: {
        lines: { include: { inventoryItem: { select: INVENTORY_ITEM_SELECT } } },
        approvals: true,
      },
    });
      },
      { timeout: 20000, maxWait: 5000 },
    );

    return this.serializePurchaseRequisition(updated);
  }

  async uploadLineReceipt(
    prId: string,
    lineId: string,
    user: { id: string; role: Roles },
    file: Express.Multer.File,
  ) {
    if (user.role !== Roles.FieldProcurement) {
      throw new ForbiddenException('Only Field Procurement can upload receipts');
    }

    const mime = file.mimetype ?? '';
    if (!/^(image\/(jpeg|jpg|png|gif|webp)|application\/pdf)$/i.test(mime)) {
      throw new BadRequestException('Unsupported file type; please upload an image or PDF receipt');
    }

    const pr = await this.prisma.purchaseRequisition.findUnique({
      where: { id: prId },
      include: { lines: { include: { inventoryItem: { select: INVENTORY_ITEM_SELECT } } } },
    });
    if (!pr) throw new NotFoundException('PR not found');
    if (pr.stage !== 'FieldProcurement') {
      throw new BadRequestException('Receipts can only be uploaded at the Field Procurement stage');
    }

    const line = pr.lines.find((l) => l.id === lineId);
    if (!line) throw new BadRequestException('Line not found on this purchase requisition');

    const uploadsRoot = join(process.cwd(), 'uploads', 'pr-receipts');
    await fsp.mkdir(uploadsRoot, { recursive: true });

    const inputPath =
      (file as any).path ||
      (((file as any).destination && file.filename) ? join((file as any).destination, file.filename) : undefined);

    const baseName =
      file.filename?.replace(/\.[^.]+$/, '') ||
      `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const ext = extname(file.originalname || '') || extname(file.filename || '') || '';
    const newName = `${baseName}${ext}`;
    const finalPath = join(uploadsRoot, newName);

    if (inputPath) {
      await fsp.rename(inputPath, finalPath);
    } else if ((file as any).buffer) {
      await fsp.writeFile(finalPath, (file as any).buffer);
    } else {
      throw new BadRequestException('Invalid upload payload');
    }

    const url = `/uploads/pr-receipts/${newName}`;
    const meta = this.parseLineNote(line.note);
    meta.receiptUrl = url;
    meta.receiptFilename = file.originalname || newName;

    const lineDelegate = 'prLine' in this.prisma ? this.prisma.prLine : (this.prisma as any).pRLine;
    const updatedLine = await lineDelegate.update({
      where: { id: line.id },
      data: { note: this.serializeLineNote(meta) },
    });

    return { line: { ...updatedLine, quantity: this.toNumber(updatedLine.quantity) } };
  }

  async findAll(user?: { id?: string; role?: Roles | null }) {
    await this.schemaReady;
    const where: Prisma.PurchaseRequisitionWhereInput = {};
    if (user?.role === Roles.FieldProcurement) {
      where.stage = { notIn: ['ApprovedDone', 'GRN_Inventory'] };
    }
    if (user?.role === Roles.OfficeManager) {
      where.workflow = PRWorkflow.OFFICE;
    }
    const list = await this.prisma.purchaseRequisition.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        lines: true,
        approvals: { orderBy: { createdAt: 'asc' }, select: { fromStage: true, toStage: true, action: true, role: true, createdAt: true } },
        attachments: true,
        materialRequest: {
          select: {
            id: true,
            refNo: true,
            site: true,
            requester: true,
            purpose: true,
            stage: true,
          },
        },
      },
    });
    const serialized = list.map((pr) => this.serializePurchaseRequisition(pr));
    if (user?.role === Roles.FieldProcurement) {
      return serialized.map((pr) => this.restrictFieldProcurementView(pr));
    }
    return serialized;
  }

  async findOne(id: string) {
    await this.schemaReady;
    const pr = await this.prisma.purchaseRequisition.findUnique({
      where: { id },
      include: {
        lines: true,
        approvals: { orderBy: { createdAt: 'asc' }, select: { fromStage: true, toStage: true, action: true, role: true, createdAt: true } },
        attachments: true,
        // cast to any to tolerate pending prisma generate
        paymentSlips: { include: { vendor: true } } as any,
        materialRequest: {
          select: {
            id: true,
            refNo: true,
            site: true,
            requester: true,
            purpose: true,
            stage: true,
          },
        },
      },
    });
    if (!pr) throw new NotFoundException('PR not found');
    return this.serializePurchaseRequisition(pr);
  }

  async addAttachment(
    prId: string,
    file: Express.Multer.File,
    caption?: string,
    actor?: { id?: string; role?: Roles | null },
  ) {
    await this.schemaReady;
    const pr = await this.prisma.purchaseRequisition.findUnique({
      where: { id: prId },
      include: { approvals: true },
    });
    if (!pr) throw new NotFoundException('PR not found');
    const isFinanceUploader =
      actor?.role === Roles.FinanceBudget || actor?.role === Roles.FinancePayment;
    if (!isFinanceUploader) {
      throw new ForbiddenException('Only Finance team can upload payment slips');
    }
    if (!['FinancePayment', 'FinanceAdminReview'].includes(pr.stage as PRStage)) {
      throw new BadRequestException('Payment slips can only be uploaded during finance stages');
    }

     const mime = file.mimetype ?? '';
     if (!/^(image\/(jpeg|jpg|png|gif|webp)|application\/pdf)$/i.test(mime)) {
       throw new BadRequestException('Unsupported file type; please upload an image or PDF');
     }

    const uploadsRoot = join(process.cwd(), 'uploads');
    await fsp.mkdir(uploadsRoot, { recursive: true });

    // support both diskStorage (path) and memoryStorage (buffer)
    const inputPath =
      (file as any).path ||
      (((file as any).destination && file.filename) ? join((file as any).destination, file.filename) : undefined);

    const baseName =
      file.filename?.replace(/\.[^.]+$/, '') ||
      `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const ext = extname(file.originalname || '') || extname(file.filename || '') || '';
    const newName = `${baseName}${ext}`;
    const finalPath = join(uploadsRoot, newName);

    if (inputPath) {
      await fsp.rename(inputPath, finalPath); // disk -> final
    } else if ((file as any).buffer) {
      await fsp.writeFile(finalPath, (file as any).buffer); // memory -> final
    } else {
      throw new BadRequestException('Invalid upload payload');
    }

    const url = `/uploads/${newName}`;
    const normalizedCaption = caption?.trim() || 'Payment Slip';

    return this.prisma.attachment.create({
      data: {
        prId,
        filename: newName,
        original: file.originalname ?? newName,
        mimeType: file.mimetype ?? 'application/octet-stream',
        size: file.size ?? 0,
        url,
        caption: normalizedCaption,
      },
    });
  }

  async listAttachments(prId: string) {
    await this.schemaReady;
    return this.prisma.attachment.findMany({
      where: { prId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async removeAttachment(attId: string) {
    await this.schemaReady;
    return this.prisma.attachment.delete({ where: { id: attId } });
  }

  // ----- Payment slips per vendor (Finance only edit; others view) -----
  private async ensureVendor(input: { vendorId?: string | null; vendorName?: string | null }): Promise<Vendor> {
    const { vendorId, vendorName } = input;
    if (vendorId) {
      const existing = await this.prisma.vendor.findUnique({ where: { id: vendorId } });
      if (!existing) throw new NotFoundException('Vendor not found');
      return existing;
    }
    const name = vendorName?.trim();
    if (!name) throw new BadRequestException('Vendor name is required');
    const existing = await this.prisma.vendor.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
    });
    if (existing) return existing;
    return this.prisma.vendor.create({ data: { name } });
  }

  private async ensureLineVendor(
    tx: Prisma.TransactionClient,
    meta: { vendor?: string; vendorId?: string; vendorBank?: string; vendorAccount?: string },
  ): Promise<Vendor | null> {
    const vendorName = meta.vendor?.trim();
    const vendorId = meta.vendorId?.trim();
    const bank = meta.vendorBank?.trim();
    const account = meta.vendorAccount?.trim();
    if (!vendorId && !vendorName) return null;

    const updateData: Prisma.VendorUpdateInput = {};
    if (vendorName) updateData.name = vendorName;
    if (bank) updateData.bankName = bank;
    if (account) updateData.bankAccount = account;

    if (vendorId) {
      if (Object.keys(updateData).length) {
        return tx.vendor.update({ where: { id: vendorId }, data: updateData });
      }
      return tx.vendor.findUnique({ where: { id: vendorId } });
    }

    if (!vendorName) return null;

    const existing = await tx.vendor.findFirst({
      where: { name: { equals: vendorName, mode: 'insensitive' } },
    });
    if (existing) {
      if (Object.keys(updateData).length) {
        return tx.vendor.update({ where: { id: existing.id }, data: updateData });
      }
      return existing;
    }

    return tx.vendor.create({
      data: {
        name: vendorName,
        bankName: bank ?? null,
        bankAccount: account ?? null,
      },
    });
  }

  async uploadPaymentSlip(
    prId: string,
    opts: {
      vendorId?: string;
      vendorName?: string;
      caption?: string;
      file: Express.Multer.File;
      actor?: { id?: string; role?: Roles | null };
    },
  ) {
    await this.schemaReady;
    const { file, vendorId, vendorName, caption, actor } = opts;
    const pr = await this.prisma.purchaseRequisition.findUnique({ where: { id: prId } });
    if (!pr) throw new NotFoundException('PR not found');
    const actorRole = actor?.role ?? null;
    if (!actorRole || (actorRole !== Roles.FinanceBudget && actorRole !== Roles.FinancePayment)) {
      throw new ForbiddenException('Only Finance can upload payment slips');
    }

    const mime = file.mimetype ?? '';
    if (!/^(image\/(jpeg|jpg|png|gif|webp)|application\/pdf)$/i.test(mime)) {
      throw new BadRequestException('Unsupported file type; please upload an image or PDF');
    }

    const vendor = await this.ensureVendor({ vendorId, vendorName });

    const uploadsRoot = join(process.cwd(), 'uploads');
    await fsp.mkdir(uploadsRoot, { recursive: true });
    const baseName =
      file.filename?.replace(/\.[^.]+$/, '') ||
      `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const ext = extname(file.originalname || '') || extname(file.filename || '') || '';
    const newName = `${baseName}${ext}`;
    const finalPath = join(uploadsRoot, newName);

    const inputPath =
      (file as any).path ||
      (((file as any).destination && file.filename) ? join((file as any).destination, file.filename) : undefined);

    if (inputPath) {
      await fsp.rename(inputPath, finalPath);
    } else if ((file as any).buffer) {
      await fsp.writeFile(finalPath, (file as any).buffer);
    } else {
      throw new BadRequestException('Invalid upload payload');
    }

    const url = `/uploads/${newName}`;
    const normalizedCaption = caption?.trim() || 'Payment Slip';

    // Replace existing slip for this vendor+PR (unique constraint)
    const createdById =
      actor?.id && actorRole ? await this.ensureActorUser({ id: actor.id, role: actorRole }) : null;
    return this.prisma.paymentSlip.upsert({
      where: { prId_vendorId: { prId, vendorId: vendor.id } },
      create: {
        prId,
        vendorId: vendor.id,
        filename: newName,
        original: file.originalname ?? newName,
        mimeType: file.mimetype ?? 'application/octet-stream',
        size: file.size ?? 0,
        url,
        caption: normalizedCaption,
        createdById,
      },
      update: {
        filename: newName,
        original: file.originalname ?? newName,
        mimeType: file.mimetype ?? 'application/octet-stream',
        size: file.size ?? 0,
        url,
        caption: normalizedCaption,
      },
    });
  }

  async listPaymentSlips(prId: string) {
    await this.schemaReady;
    return this.prisma.paymentSlip.findMany({
      where: { prId },
      include: { vendor: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async removePaymentSlip(slipId: string) {
    await this.schemaReady;
    return this.prisma.paymentSlip.delete({ where: { id: slipId } });
  }

  async getQueue(user: { id?: string; role: Roles; site?: string }) {
    await this.schemaReady;
    if (user.role === Roles.OfficeManager) {
      const actorId = user.id ? await this.ensureActorUser({ id: user.id, role: Roles.OfficeManager }) : null;
      const list = await this.prisma.purchaseRequisition.findMany({
        where: {
          workflow: PRWorkflow.OFFICE,
          stage: 'OfficeProcurement',
          ...(actorId ? { createdById: actorId } : {}),
        },
        orderBy: { createdAt: 'desc' },
        include: {
          lines: true,
          approvals: { orderBy: { createdAt: 'asc' }, select: { fromStage: true, toStage: true, action: true, role: true, createdAt: true } },
          attachments: true,
        },
      });
      return list.map((pr) => this.serializePurchaseRequisition(pr));
    }
    // PR stages owned by this role
    const baseStages = Object.entries(StageRole)
      .filter(([, role]) => role === user.role)
      .map(([stage]) => stage as PRStage);
    const extraStages: PRStage[] = [];
    if (user.role === Roles.FinancePayment) {
      extraStages.push('LogisticsOfficer', 'FinanceBudget', 'FinanceAdminReview');
    }
    if (user.role === Roles.CEO) {
      extraStages.push('DeputyCEO');
    }
    if (user.role === Roles.DeputyCEO) {
      extraStages.push('CEO');
    }
    const stageList = Array.from(new Set([...baseStages, ...extraStages]));

   // src/pr/pr.service.ts  -> getQueue()
    const list = await this.prisma.purchaseRequisition.findMany({
      where: {
        stage: { in: stageList },
        ...(user.role === 'Operations' && user.site
          ? { site: user.site }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        lines: true,
        approvals: { orderBy: { createdAt: 'asc' }, select: { fromStage: true, toStage: true, action: true, role: true, createdAt: true } },
        attachments: true,
      },
    });

    return list.map((pr) => this.serializePurchaseRequisition(pr));

  }

  async advance(
    prId: string,
    user: { id: string; role: Roles },
    opts: {
      action: 'approve' | 'reject';
      comment?: string;
      sendBackTo?: Roles;
      rejectedQuantities?: Array<{ lineId: string; rejectedQty: number }>;
    },
  ) {
    await this.schemaReady;
    const pr = await this.prisma.purchaseRequisition.findUnique({
      where: { id: prId },
      include: {
        approvals: {
          orderBy: { createdAt: 'asc' },
          select: { fromStage: true, toStage: true, action: true, role: true },
        },
        lines: true,
      },
    });
    if (!pr) throw new NotFoundException('PR not found');

    // Only allowed roles can act
    if (!this.canActOnStage(pr.stage as PRStage, user.role)) {
      throw new ForbiddenException('Not your stage');
    }

    const actorId = await this.ensureActorUser(user);
    const isOfficeWorkflow = pr.workflow === PRWorkflow.OFFICE;
    const approvals =
      (pr.approvals as Array<{ fromStage: PRStage; toStage: PRStage; action?: string }>) ?? [];
    const fieldApproveCount = approvals.filter(
      (a) => a.fromStage === 'FieldProcurement' && a.action === 'approve',
    ).length;
    const financePaymentApproved = approvals.some(
      (a) => a.fromStage === 'FinancePayment' && a.action === 'approve',
    );
    const financeBudgetApproved = approvals.some(
      (a) => a.fromStage === 'FinanceBudget' && a.action === 'approve',
    );

    let toStage: PRStage;

    if (opts.action === 'approve') {
      if (isOfficeWorkflow) {
        const officeNext = this.nextOfficeStage(pr.stage as PRStage, pr.approvals ?? []);
        if (officeNext) {
          toStage = officeNext;
        } else {
          toStage = 'GRN_Inventory';
        }
      } else if (pr.stage === 'QualityAssurance') {
        toStage = 'GRN_Inventory';
      } else if (pr.stage === 'InventoryManager') {
        // Inventory approval completes and moves to GRN/stock received
        toStage = 'GRN_Inventory';
      } else if (pr.stage === 'FinanceBudget') {
        // First pass finance review: FinanceBudget -> FinancePayment
        if (!financePaymentApproved && fieldApproveCount === 0) {
          toStage = 'FinancePayment';
        } else {
          toStage = nextStageFromRole(NextRole[pr.stage as PRStage]);
        }
      } else if (pr.stage === 'FieldProcurement') {
        // Field Procurement resolving any pending partial rejections moves forward to Finance
        await this.resolvePendingPartials(pr);
        toStage = financePaymentApproved ? 'LogisticsManager' : 'FinanceBudget';
      } else if (pr.stage === 'LogisticsOfficer') {
        if (fieldApproveCount >= 2) {
          toStage = 'InventoryManager';
        } else {
          toStage = nextStageFromRole(NextRole[pr.stage as PRStage]);
        }
      } else if (pr.stage === 'LogisticsManager') {
        toStage = fieldApproveCount >= 2 ? 'InventoryManager' : 'FinanceBudget';
      } else {
        const nextRole = NextRole[pr.stage as PRStage];
        let nextResolved = nextStageFromRole(nextRole);
        if (pr.stage === 'FinancePayment' && !financePaymentApproved && fieldApproveCount === 0 && financeBudgetApproved) {
          nextResolved = 'FieldProcurement';
        }
        toStage = nextResolved;
      }
    } else {
      // --- Rejection routing: return to stage that sent the current step ---
      const latestInbound = (pr.approvals ?? [])
        .filter((a) => a.toStage === (pr.stage as PRStage))
        .slice(-1)[0];
      if (latestInbound?.fromStage) {
        toStage = latestInbound.fromStage as PRStage;
      } else {
        // fallback to previous behavior
        if (user.role === Roles.CEO || user.role === Roles.DeputyCEO) {
          toStage = 'FinanceBudget';
        } else {
          const defaultBack = isOfficeWorkflow ? Roles.OfficeManager : Roles.LogisticsManager;
          const backRole: Roles = opts.sendBackTo ?? defaultBack;
          toStage = stageFromRole(backRole);
        }
      }

      // Partial rejection (Logistics Manager only): adjust quantities before writing approval
      if (
        user.role === Roles.LogisticsManager &&
        Array.isArray(opts.rejectedQuantities) &&
        opts.rejectedQuantities.length
      ) {
        const lineDelegate = ('prLine' in this.prisma ? this.prisma.prLine : (this.prisma as any).pRLine);
        for (const entry of opts.rejectedQuantities) {
          const line = await lineDelegate.findUnique({ where: { id: entry.lineId } });
          if (!line) continue;
          const currentQty = this.toNumber(line.quantity) ?? 0;
          const rejected = Number(entry.rejectedQty);
          if (!Number.isFinite(rejected) || rejected <= 0 || rejected > currentQty) continue;
          const remaining = Math.max(0, currentQty - rejected);
          const meta = this.parseLineNote(line.note as any);
          (meta as any).rejectedQty = rejected;
          (meta as any).rejectedStatus = 'pending';
          await lineDelegate.update({
            where: { id: line.id },
            data: {
              quantity: remaining,
              estimatedTotalPrice:
                line.estimatedUnitPrice != null ? new Prisma.Decimal(remaining * this.toNumber(line.estimatedUnitPrice)!) : line.estimatedTotalPrice,
              actualTotalPrice:
                line.actualUnitPrice != null ? new Prisma.Decimal(remaining * this.toNumber(line.actualUnitPrice)!) : line.actualTotalPrice,
              note: JSON.stringify(meta),
            },
          });
        }
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      // 1) Move PR to the next stage and set the owning role
      const updated = await tx.purchaseRequisition.update({
        where: { id: pr.id },
        data: {
          stage: toStage,
         
          updatedAt: new Date(),
        },
      });
    
      // 2) Write approval history
      // NOTE: Use the delegate that matches your Prisma model:
      // - If your model is `model PrApproval { ... }`  -> tx.prApproval
      // - If your model is `model PRApproval { ... }`  -> tx.pRApproval
      const createApproval = ('prApproval' in tx ? tx.prApproval : (tx as any).pRApproval).create;
    
      await createApproval({
        data: {
          prId: pr.id,
          actorId,
          role: user.role,                         // Roles enum
          action: opts.action,                     // 'approve' | 'reject' (matches your enum if named that)
          comment: opts.comment ?? null,           // null, not undefined
          fromStage: pr.stage as PRStage,
          toStage,
        },
      });
    
      return updated;
    });

    let finalRecord = updated;
    let finalStage = toStage;

    if (opts.action === 'approve' && toStage === 'GRN_Inventory') {
      if (this.hasPendingPartial(pr)) {
        throw new BadRequestException('Resolve pending partial rejections before completion.');
      }
      finalRecord = await this.finalizeAfterQualityCheck(updated, user, opts.comment ?? null);
      finalStage = finalRecord.stage as PRStage;
    }

    await this.syncMaterialRequestStage(pr, finalRecord, finalStage, opts);
    await this.notifications.notifyPrStageChange({
      pr: finalRecord,
      fromStage: pr.stage as PRStage,
      toStage: finalStage,
      action: opts.action,
      triggeredById: actorId,
      triggeredByRole: user.role,
    });
    return this.serializePurchaseRequisition(finalRecord);
  }

  private hasPendingPartial(pr: { lines?: Array<{ note?: string | null }> }): boolean {
    const lines = pr.lines ?? [];
    return lines.some((line) => {
      const meta = this.parseLineNote(line.note ?? null);
      return meta.rejectedQty && (!meta.rejectedStatus || meta.rejectedStatus === 'pending');
    });
  }

  private async resolvePendingPartials(pr: { id: string; lines?: Array<{ id: string; note?: string | null }> }) {
    const lines = pr.lines ?? [];
    const lineDelegate = ('prLine' in this.prisma ? this.prisma.prLine : (this.prisma as any).pRLine);
    for (const line of lines) {
      const meta = this.parseLineNote(line.note ?? null);
      if (meta.rejectedQty && (!meta.rejectedStatus || meta.rejectedStatus === 'pending')) {
        meta.rejectedStatus = 'resolved';
        meta.comment = `${meta.comment ? `${meta.comment} ` : ''}Resolved ${new Date().toISOString()}`;
        await lineDelegate.update({
          where: { id: line.id },
          data: { note: JSON.stringify(meta) },
        });
      }
    }
  }

  private canActOnStage(stage: PRStage, role: Roles) {
    const owner = StageRole[stage];
    if (owner === role) return true;
    // Executives (CEO & DeputyCEO) can act on either executive stage
    if ((stage === 'DeputyCEO' || stage === 'CEO') && (role === Roles.CEO || role === Roles.DeputyCEO)) {
      return true;
    }
    if (
      stage === 'LogisticsManager' &&
      (role === Roles.LogisticsManager || role === Roles.LogisticsOfficer)
    )
      return true;
    if (
      stage === 'LogisticsOfficer' &&
      (role === Roles.LogisticsManager || role === Roles.LogisticsOfficer)
    )
      return true;
    // Finance Manager can handle logistics & finance officer responsibilities
    if (role === Roles.FinancePayment && ['LogisticsOfficer', 'FinanceBudget', 'FinanceAdminReview'].includes(stage)) {
      return true;
    }
    return false;
  }

  private parseLineNote(note: string | null): {
    vendor?: string;
    receiptRef?: string;
    comment?: string;
    receiptUrl?: string;
    receiptFilename?: string;
    condition?: string;
    actualQty?: number;
    vendorId?: string;
    vendorBank?: string;
    vendorAccount?: string;
    receiptStatus?: string;
    receiptDueAt?: string;
    financeReceiptNote?: string;
    rejectedQty?: number;
    rejectedStatus?: string;
  } {
    if (!note) return {};
    try {
      const parsed = JSON.parse(note);
      if (parsed && typeof parsed === 'object') {
        const meta: any = {};
        if (typeof parsed.vendor === 'string') meta.vendor = parsed.vendor;
        if (typeof parsed.receiptRef === 'string') meta.receiptRef = parsed.receiptRef;
        if (typeof parsed.comment === 'string') meta.comment = parsed.comment;
        if (typeof parsed.receiptUrl === 'string') meta.receiptUrl = parsed.receiptUrl;
        if (typeof parsed.receiptFilename === 'string') meta.receiptFilename = parsed.receiptFilename;
        if (typeof parsed.condition === 'string') meta.condition = parsed.condition;
        if (typeof parsed.vendorId === 'string') meta.vendorId = parsed.vendorId;
        if (typeof parsed.vendorBank === 'string') meta.vendorBank = parsed.vendorBank;
        if (typeof parsed.vendorAccount === 'string') meta.vendorAccount = parsed.vendorAccount;
        if (typeof parsed.actualQty === 'number' && Number.isFinite(parsed.actualQty)) {
          meta.actualQty = parsed.actualQty;
        }
        if (typeof parsed.receiptStatus === 'string') meta.receiptStatus = parsed.receiptStatus;
        if (typeof parsed.receiptDueAt === 'string') meta.receiptDueAt = parsed.receiptDueAt;
        if (typeof parsed.financeReceiptNote === 'string') meta.financeReceiptNote = parsed.financeReceiptNote;
        if (typeof parsed.rejectedQty === 'number' && Number.isFinite(parsed.rejectedQty)) meta.rejectedQty = parsed.rejectedQty;
        if (typeof parsed.rejectedStatus === 'string') meta.rejectedStatus = parsed.rejectedStatus;
        return meta;
      }
    } catch (_err) {
      // ignore invalid JSON
    }
    return note ? { comment: note } : {};
  }

  private serializeLineNote(meta: {
    vendor?: string;
    receiptRef?: string;
    comment?: string;
    receiptUrl?: string;
    receiptFilename?: string;
    condition?: string;
    actualQty?: number | null;
    vendorId?: string;
    vendorBank?: string;
    vendorAccount?: string;
    receiptStatus?: string;
    receiptDueAt?: string;
    financeReceiptNote?: string;
  }): string | null {
    const cleaned: Record<string, string> = {};
    if (meta.vendor?.trim()) cleaned.vendor = meta.vendor.trim();
    if (meta.receiptRef?.trim()) cleaned.receiptRef = meta.receiptRef.trim();
    if (meta.comment?.trim()) cleaned.comment = meta.comment.trim();
    if (meta.receiptUrl) cleaned.receiptUrl = meta.receiptUrl;
    if (meta.receiptFilename) cleaned.receiptFilename = meta.receiptFilename;
    if (meta.condition?.trim()) cleaned.condition = meta.condition.trim();
    if (meta.vendorId?.trim()) cleaned.vendorId = meta.vendorId.trim();
    if (meta.vendorBank?.trim()) cleaned.vendorBank = meta.vendorBank.trim();
    if (meta.vendorAccount?.trim()) cleaned.vendorAccount = meta.vendorAccount.trim();
    if (meta.actualQty != null && Number.isFinite(meta.actualQty)) {
      cleaned.actualQty = String(this.roundToTwo(meta.actualQty));
    }
    if (meta.receiptStatus) cleaned.receiptStatus = meta.receiptStatus;
    if (meta.receiptDueAt?.trim()) cleaned.receiptDueAt = meta.receiptDueAt.trim();
    if (meta.financeReceiptNote?.trim()) cleaned.financeReceiptNote = meta.financeReceiptNote.trim();
    return Object.keys(cleaned).length ? JSON.stringify(cleaned) : null;
  }

  private restrictFieldProcurementView<T extends { lines?: any[]; estSubtotal?: any }>(pr: T): T {
    const restricted: any = { ...pr };
    restricted.estSubtotal = null;
    if (Array.isArray(restricted.lines)) {
      restricted.lines = restricted.lines.map((line: any) => ({
        ...line,
        estimatedUnitPrice: null,
        estimatedTotalPrice: null,
      }));
    }
    return restricted;
  }

  private async generateNextRef(
    date: Date,
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<string> {
    const datePart = date.toISOString().slice(0, 10).replace(/-/g, '');
    const latest = await db.purchaseRequisition.findFirst({
      where: { refNo: { startsWith: `PR-${datePart}-` } },
      orderBy: { refNo: 'desc' },
      select: { refNo: true },
    });
    let seq = 1;
    if (latest?.refNo) {
      const match = latest.refNo.match(/-(\d{3,})$/);
      if (match) {
        const parsed = Number(match[1]);
        if (Number.isFinite(parsed)) seq = parsed + 1;
      }
    }
    return `PR-${datePart}-${String(seq).padStart(3, '0')}`;
  }

  private async syncMaterialRequestStage(
    before: PurchaseRequisition,
    after: PurchaseRequisition,
    toStage: PRStage,
    opts: { action: 'approve' | 'reject'; comment?: string; sendBackTo?: Roles },
  ) {
    const mrId = after.mrId ?? before.mrId;
    if (!mrId) return;

    let next: MaterialRequestStage | null = null;
    if (toStage === 'FinanceBudget') {
      next = MaterialRequestStage.AwaitingProcurement;
    } else if (toStage === 'FieldProcurement') {
      next = MaterialRequestStage.AwaitingProcurement;
    } else if (toStage === 'GRN_Inventory' || toStage === 'ApprovedDone') {
      next = MaterialRequestStage.Completed;
    } else if (opts.action === 'reject') {
      next = MaterialRequestStage.AwaitingProcurement;
    }

    if (next) {
      await this.prisma.materialRequest.update({
        where: { id: mrId },
        data: { stage: next },
      });
    }
  }

  private async finalizeAfterQualityCheck(
    pr: PurchaseRequisition,
    user: { id: string; role: Roles },
    qaComment: string | null,
  ): Promise<PurchaseRequisition> {
    return this.prisma.$transaction(async (tx) => {
      let workingPr = pr;
      if (!pr.grnNo || !pr.grnIssuedAt || !pr.grnIssuedBy) {
        workingPr = await this.ensureGrnRecord(tx, workingPr, user);
      }
      const receiptNotes: string[] = [];
      const prWithLines = await tx.purchaseRequisition.findUnique({
        where: { id: workingPr.id },
        include: {
          lines: true,
          materialRequest: { select: { site: true } },
        },
      });
      if (!prWithLines) throw new NotFoundException('PR not found');
      const prLineDelegate =
        'prLine' in tx ? (tx as any).prLine : (tx as any).pRLine;

      for (const line of prWithLines.lines) {
        const qtyNumber = this.toNumber(line.quantity) ?? 0;
        if (qtyNumber <= 0) continue;
        let inventoryItemId = line.inventoryItemId;
        if (!inventoryItemId) {
          const normalizedName = line.itemType?.trim();
          if (normalizedName) {
            const existingItem = await tx.inventoryItem.findFirst({
              where: {
                OR: [
                  { nameEn: { equals: normalizedName, mode: 'insensitive' } },
                  { nameAm: { equals: normalizedName, mode: 'insensitive' } },
                ],
              },
              select: { id: true },
            });
            if (existingItem) {
              inventoryItemId = existingItem.id;
            }
          }
          if (!inventoryItemId) {
            const createdItem = await this.createInventoryItemFromLine(tx, line);
            inventoryItemId = createdItem.id;
          }
          await prLineDelegate.update({
            where: { id: line.id },
            data: { inventoryItemId },
          });
        }
        if (!inventoryItemId) continue;

        const increment = Math.max(0, Math.round(qtyNumber));
        if (increment === 0) continue;

        const inventory = await tx.inventoryItem.findUnique({
          where: { id: inventoryItemId },
          select: {
            stock: true,
            code: true,
            nameAm: true,
            nameEn: true,
            unitEn: true,
            unitAm: true,
          },
        });
        const current = inventory?.stock ?? 0;
        const nextStock = current + increment;
        const data: Prisma.InventoryItemUpdateInput = { stock: nextStock };
        if (line.actualUnitPrice != null) {
          data.lastPurchasePrice = new Prisma.Decimal(line.actualUnitPrice as any);
        }
        await tx.inventoryItem.update({
          where: { id: inventoryItemId },
          data,
        });

        receiptNotes.push(`${line.itemType}: +${increment} ${line.unit}`);

        await tx.inventoryMovement.create({
          data: {
            item: { connect: { id: inventoryItemId } },
            type: 'Receipt',
            department: prWithLines.materialRequest?.site ?? null,
            reference: workingPr.refNo,
            sku: inventory?.code ?? null,
            name: inventory?.nameEn ?? inventory?.nameAm ?? line.itemType,
            qtyIn: new Prisma.Decimal(increment),
            qtyOut: null,
            balance: new Prisma.Decimal(nextStock),
            status: 'Posted',
            date: new Date(),
          },
        });
      }

      if (workingPr.mrId) {
        const mr = await tx.materialRequest.findUnique({
          where: { id: workingPr.mrId },
          include: { items: true },
        });

        if (mr) {
          for (const item of mr.items) {
            if (!item.inventoryItemId) continue;
            const qtyNumber = Number(item.quantity);
            if (!Number.isFinite(qtyNumber) || qtyNumber <= 0) continue;

            const increment = Math.max(0, Math.round(qtyNumber));
            if (increment === 0) continue;

            const inventory = await tx.inventoryItem.findUnique({
              where: { id: item.inventoryItemId },
              select: { stock: true, code: true, nameAm: true, nameEn: true, unitEn: true, unitAm: true },
            });
            const current = inventory?.stock ?? 0;
            const nextStock = current + increment;
            await tx.inventoryItem.update({
              where: { id: item.inventoryItemId },
              data: { stock: nextStock },
            });

            receiptNotes.push(`${item.name}: +${increment} ${item.unit}`);

            await tx.inventoryMovement.create({
              data: {
                item: { connect: { id: item.inventoryItemId } },
                type: 'Receipt',
                department: mr?.site ?? null,
                reference: workingPr.refNo,
                sku: inventory?.code ?? null,
                name: inventory?.nameEn ?? inventory?.nameAm ?? item.name,
                qtyIn: new Prisma.Decimal(increment),
                qtyOut: null,
                balance: new Prisma.Decimal(nextStock),
                status: 'Posted',
                date: new Date(),
              },
            });
          }
        }
      }

      const updated = await tx.purchaseRequisition.update({
        where: { id: workingPr.id },
        data: {
          stage: 'ApprovedDone',
          updatedAt: new Date(),
        },
      });

      const approvalDelegate =
        'prApproval' in tx ? tx.prApproval : (tx as any).pRApproval;

      const commentParts: string[] = [];
      if (receiptNotes.length) {
        commentParts.push(`Inventory updated: ${receiptNotes.join(', ')}`);
      }
      if (qaComment?.trim()) {
        commentParts.push(`QA note: ${qaComment.trim()}`);
      }
      commentParts.push('Finance notified for closure');

      await approvalDelegate.create({
        data: {
          prId: workingPr.id,
          actorId: user.id,
          role: user.role,
          action: 'grn-recorded',
          comment: commentParts.join(' | ') || null,
          fromStage: 'GRN_Inventory',
          toStage: 'ApprovedDone',
        },
      });

      return updated;
    });
  }

  private generateDocumentCode(prefix: string, date = new Date()): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const suffix = Math.random().toString(36).slice(-4).toUpperCase();
    return `${prefix}-${year}${month}${day}-${suffix}`;
  }

  private generateGrnCode(date = new Date()): string {
    return this.generateDocumentCode('GRN', date);
  }
  private async ensureGrnRecord(
    tx: Prisma.TransactionClient,
    pr: PurchaseRequisition,
    actor: { id: string; role: Roles },
  ): Promise<PurchaseRequisition> {
    if (pr.grnNo && pr.grnIssuedAt && pr.grnIssuedBy) return pr;
    const now = new Date();
    const grnNo = pr.grnNo ?? this.generateGrnCode(now);
    const issuedAt = pr.grnIssuedAt ?? now;
    const issuedBy = pr.grnIssuedBy ?? actor.id;
    return tx.purchaseRequisition.update({
      where: { id: pr.id },
      data: {
        grnNo,
        grnIssuedAt: issuedAt,
        grnIssuedBy: issuedBy,
      },
    });
  }


  private async ensureActorUser(user: { id: string; role: Roles }): Promise<string> {
    const actorId = user.id || `role-${user.role.toLowerCase()}`;
    const existing = await this.prisma.user.findUnique({ where: { id: actorId } });
    if (existing) return actorId;

    const roleRecord = await this.prisma.role.upsert({
      where: { name: user.role },
      update: {},
      create: { id: randomUUID(), name: user.role },
    });

    await this.prisma.user.create({
      data: {
        id: actorId,
        email: `${actorId}@workflow.local`,
        passwordHash: 'stub',
        role: user.role,
        roleId: roleRecord.id,
      },
    });
    return actorId;
  }

  private generateInventoryCode() {
    return `INV-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(-4)
      .toUpperCase()}`;
  }

  private nextOfficeStage(stage: PRStage, approvals: { fromStage: PRStage; toStage: PRStage }[]): PRStage | null {
    switch (stage) {
      case 'OfficeProcurement':
        return 'LogisticsManager';
      case 'LogisticsManager':
        return 'FinanceOfficer';
      case 'FinanceOfficer':
        return 'FinancePayment';
      case 'FinancePayment': {
        const hasInitial = approvals.some(
          (approval) => approval.fromStage === 'FinancePayment' && approval.toStage === 'DeputyCEO',
        );
        return hasInitial ? 'LogisticsOfficer' : 'DeputyCEO';
      }
      case 'DeputyCEO':
        return 'FieldProcurement';
      case 'CEO':
        return 'FieldProcurement';
      case 'FieldProcurement':
        return 'FinanceOfficer';
      case 'LogisticsOfficer':
        return 'InventoryManager';
      case 'InventoryManager':
        return 'GRN_Inventory';
      default:
        return null;
    }
  }

  private async createInventoryItemFromLine(
    tx: Prisma.TransactionClient,
    line: PRLine,
  ) {
    const meta = this.parseLineNote(line.note ?? null);
    const notesParts: string[] = [];
    if (meta.vendor) notesParts.push(`Vendor: ${meta.vendor}`);
    if (meta.comment) notesParts.push(meta.comment);
    const notes = notesParts.length ? notesParts.join(' | ') : null;
    return tx.inventoryItem.create({
      data: {
        code: this.generateInventoryCode(),
        nameAm: line.itemType,
        nameEn: line.itemType,
        unitEn: line.unit ?? 'unit',
        unitAm: line.unit ?? 'unit',
        stock: 0,
        lastPurchasePrice:
          line.actualUnitPrice != null ? new Prisma.Decimal(line.actualUnitPrice as any) : null,
        notes,
      },
    });
  }

  private async ensureSchema(): Promise<void> {
    try {
      const columns = (await this.prisma.$queryRawUnsafe(`
        SELECT column_name FROM information_schema.columns WHERE table_name = 'PurchaseRequisition';
      `)) as Array<{ column_name: string }>;
      const names = new Set(columns.map((c) => c.column_name));

      if (!names.has('sivNo') || !names.has('sivIssuedAt') || !names.has('sivIssuedBy')) {
        await this.prisma.$executeRawUnsafe(`
          ALTER TABLE "PurchaseRequisition"
            ADD COLUMN IF NOT EXISTS "sivNo" TEXT,
            ADD COLUMN IF NOT EXISTS "sivIssuedAt" TIMESTAMP(3),
            ADD COLUMN IF NOT EXISTS "sivIssuedBy" TEXT;
        `);
        await this.prisma.$executeRawUnsafe(`
          CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseRequisition_sivNo_key"
          ON "PurchaseRequisition"("sivNo");
        `);
      }

      if (!names.has('grnNo') || !names.has('grnIssuedAt') || !names.has('grnIssuedBy')) {
        await this.prisma.$executeRawUnsafe(`
          ALTER TABLE "PurchaseRequisition"
            ADD COLUMN IF NOT EXISTS "grnNo" TEXT,
            ADD COLUMN IF NOT EXISTS "grnIssuedAt" TIMESTAMP(3),
            ADD COLUMN IF NOT EXISTS "grnIssuedBy" TEXT;
        `);
        await this.prisma.$executeRawUnsafe(`
          CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseRequisition_grnNo_key"
          ON "PurchaseRequisition"("grnNo");
        `);
      }
      if (!names.has('workflow')) {
        await this.prisma.$executeRawUnsafe(`
          DO $$
          BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'PRWorkflow') THEN
              CREATE TYPE "PRWorkflow" AS ENUM ('STANDARD', 'OFFICE');
            END IF;
          END $$;
        `);
        await this.prisma.$executeRawUnsafe(`
          ALTER TABLE "PurchaseRequisition"
            ADD COLUMN IF NOT EXISTS "workflow" "PRWorkflow" NOT NULL DEFAULT 'STANDARD';
        `);
      }

      await this.prisma.$executeRawUnsafe(`
        DO $$
        BEGIN
          IF NOT EXISTS (
            SELECT 1
            FROM pg_enum e
            JOIN pg_type t ON e.enumtypid = t.oid
            WHERE t.typname = 'PRStage' AND e.enumlabel = 'OfficeProcurement'
          ) THEN
            ALTER TYPE "PRStage" ADD VALUE 'OfficeProcurement';
          END IF;
        END $$;
      `);

      for (const label of ['LogisticsManager', 'FinanceOfficer', 'InventoryManager']) {
        await this.prisma.$executeRawUnsafe(`
          DO $$
          BEGIN
            IF NOT EXISTS (
              SELECT 1
              FROM pg_enum e
              JOIN pg_type t ON e.enumtypid = t.oid
              WHERE t.typname = 'PRStage' AND e.enumlabel = '${label}'
            ) THEN
              ALTER TYPE "PRStage" ADD VALUE '${label}';
            END IF;
          END $$;
        `);
      }

      await this.prisma.$executeRawUnsafe(`
        ALTER TABLE "InventoryItem"
          ADD COLUMN IF NOT EXISTS "category" TEXT;
      `);

      await this.prisma.$executeRawUnsafe(`
        DO $$
        BEGIN
          IF NOT EXISTS (
            SELECT 1
            FROM pg_enum e
            JOIN pg_type t ON e.enumtypid = t.oid
            WHERE t.typname = 'Roles' AND e.enumlabel = 'OfficeManager'
          ) THEN
            ALTER TYPE "Roles" ADD VALUE 'OfficeManager';
          END IF;
        END $$;
      `);

      await this.prisma.$executeRawUnsafe(`
        DO $$
        BEGIN
          IF NOT EXISTS (
            SELECT 1
            FROM pg_enum e
            JOIN pg_type t ON e.enumtypid = t.oid
            WHERE t.typname = 'InventoryLocation' AND e.enumlabel = 'OFFICE'
          ) THEN
            ALTER TYPE "InventoryLocation" ADD VALUE 'OFFICE';
          END IF;
        END $$;
      `);
    } catch (err) {
      if (err instanceof PrismaClientKnownRequestError && ['P2021', 'P2022'].includes(err.code ?? '')) {
        return;
      }
      throw err;
    }
  }
}

// --- helpers (keep signatures aligned with Roles) ---
function nextStageFromRole(role: Roles | null): PRStage {
  switch (role) {
    case 'OfficeManager':    return 'OfficeProcurement';
    case 'StoreKeeper':        return 'StoreKeeper';
    case 'LogisticsOfficer':   return 'LogisticsOfficer';
    case 'LogisticsManager':   return 'LogisticsManager';
    case 'FinanceBudget':      return 'FinanceBudget';
    case 'InventoryManager':   return 'InventoryManager';
    case 'DeputyCEO':          return 'DeputyCEO';
    case 'CEO':                return 'CEO';
    case 'FieldProcurement':   return 'FieldProcurement';
    case 'FinancePayment':     return 'FinancePayment';
    case 'QualityAssurance':   return 'QualityAssurance';
    default:                   return 'ApprovedDone';
  }
}

function stageFromRole(role: Roles): PRStage {
  for (const [stage, owner] of Object.entries(StageRole) as [PRStage, Roles | null][]) {
    if (owner === role) return stage;
  }
  return 'ApprovedDone';
}
