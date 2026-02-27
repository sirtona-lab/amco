import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { CreateReturnNoteDto } from './dto/create-return-note.dto';
import { ListReturnNotesDto } from './dto/list-return-notes.dto';
import { LogisticsReviewDto } from './dto/logistics-review.dto';
import { StoreUpdateDto } from './dto/store-update.dto';
import {
  ReturnLogisticsDecision,
  ReturnLogisticsLabel,
  ReturnNoteActionType,
  ReturnNoteReason,
  ReturnNoteStatus,
} from './return-note.enums';

function notifyUsers(userIds: string[], payload: Record<string, unknown>) {
  // stubbed integration point – replace with real notification hook when ready
  if (userIds.length) {
    // eslint-disable-next-line no-console
    console.log('notifyUsers', userIds, payload);
  }
}

function notifyFinanceMissingItem(payload: Record<string, unknown>) {
  // stubbed integration point – replace with real finance notification when ready
  // eslint-disable-next-line no-console
  console.log('notifyFinanceMissingItem', payload);
}

@Injectable()
export class ReturnNotesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateReturnNoteDto, actor?: { id?: string }) {
    if (dto.returnedQuantity <= 0) {
      throw new BadRequestException('Returned quantity must be greater than zero');
    }

    const reference = await this.generateReference();

    return this.prisma.$transaction(async (tx) => {
      const data: Prisma.ReturnNoteCreateInput = {
        refNo: reference,
        itemDescription: dto.itemDescription.trim(),
        returnedQuantity: new Prisma.Decimal(dto.returnedQuantity),
        reason: dto.reason,
        status: ReturnNoteStatus.PENDING_LOGISTICS_REVIEW,
        requestorId: dto.requestorId.trim(),
        purchaseOrderRef: dto.purchaseOrderRef?.trim() || null,
        notes: dto.notes?.trim() || null,
      };

      if (dto.purchaseRequisitionId) {
        data.purchaseRequisition = { connect: { id: dto.purchaseRequisitionId } };
      }
      if (dto.inventoryItemId) {
        data.inventoryItem = { connect: { id: dto.inventoryItemId } };
      }

      const created = await tx.returnNote.create({ data });
      await this.logAction(tx, created.id, ReturnNoteActionType.CREATED, actor?.id, 'Return note created');
      return created;
    });
  }

  async findOne(id: string) {
    const note = await this.prisma.returnNote.findUnique({
      where: { id },
      include: {
        purchaseRequisition: { select: { id: true, refNo: true, purpose: true } },
        inventoryItem: { select: { id: true, nameAm: true, nameEn: true, stock: true } },
        actionLogs: { orderBy: { createdAt: 'asc' } },
        nonUsableRecord: true,
      },
    });
    if (!note) throw new NotFoundException('Return note not found');
    return note;
  }

  async findAll(query: ListReturnNotesDto) {
    const where: Prisma.ReturnNoteWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.reason) where.reason = query.reason;
    if (query.logisticsLabel) where.logisticsLabel = query.logisticsLabel;
    if (query.requestorId) where.requestorId = query.requestorId;
    if (query.inventoryItemId) where.inventoryItemId = query.inventoryItemId;
    if (query.q) {
      const term = query.q.trim();
      where.OR = [
        { refNo: { contains: term, mode: 'insensitive' } },
        { itemDescription: { contains: term, mode: 'insensitive' } },
        { purchaseOrderRef: { contains: term, mode: 'insensitive' } },
      ];
    }
    if (query.startDate || query.endDate) {
      where.createdAt = {};
      if (query.startDate) where.createdAt.gte = new Date(query.startDate);
      if (query.endDate) where.createdAt.lte = new Date(query.endDate);
    }

    return this.prisma.returnNote.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  async logisticsReview(id: string, dto: LogisticsReviewDto, actor: { id: string }) {
    const note = await this.prisma.returnNote.findUnique({ where: { id } });
    if (!note) throw new NotFoundException('Return note not found');
    if (note.status !== ReturnNoteStatus.PENDING_LOGISTICS_REVIEW) {
      throw new BadRequestException('Return note is not awaiting logistics review');
    }

    return this.prisma.$transaction(async (tx) => {
      const data: Prisma.ReturnNoteUpdateInput = {
        checkedByUserId: dto.checkedByUserId,
        logisticsApproval: dto.logisticsApproval,
        logisticsLabel: dto.logisticsLabel,
        logisticsReviewedById: actor.id,
        logisticsReviewedAt: new Date(),
        logisticsComment: dto.comments?.trim() || null,
        logisticsDamageNote: dto.damageNotes?.trim() || null,
      };

      if (note.reason === ReturnNoteReason.MISSING) {
        data.sentToFinance = true;
        data.sentToFinanceAt = new Date();
      }

      const updated = await tx.returnNote.update({ where: { id }, data });
      await this.logAction(tx, id, ReturnNoteActionType.LOGISTICS_REVIEW, actor.id, dto.comments);

      if (dto.logisticsLabel === ReturnLogisticsLabel.DAMAGED || dto.logisticsLabel === ReturnLogisticsLabel.DISPOSED) {
        notifyUsers(['procurement-manager', 'plant-manager'], { returnNoteId: id, label: dto.logisticsLabel });
      }
      if (note.reason === ReturnNoteReason.MISSING) {
        notifyFinanceMissingItem({ returnNoteId: id, refNo: note.refNo });
        await this.logAction(tx, id, ReturnNoteActionType.SENT_TO_FINANCE, actor.id, 'Missing item reported to finance');
      }

      return updated;
    });
  }

  async storeUpdate(id: string, dto: StoreUpdateDto, actor: { id: string }) {
    if (dto.confirmedQuantity <= 0) {
      throw new BadRequestException('Confirmed quantity must be greater than zero');
    }

    const note = await this.prisma.returnNote.findUnique({ where: { id } });
    if (!note) throw new NotFoundException('Return note not found');
    if (note.logisticsApproval !== ReturnLogisticsDecision.APPROVED) {
      throw new BadRequestException('Logistics approval required before store update');
    }

    if (note.status !== ReturnNoteStatus.PENDING_LOGISTICS_REVIEW) {
      throw new BadRequestException('Return note cannot be updated in its current status');
    }

    const originalQty = Number(note.returnedQuantity);
    if (dto.confirmedQuantity > originalQty) {
      throw new BadRequestException('Confirmed quantity cannot exceed returned quantity');
    }

    const confirmedDecimal = new Prisma.Decimal(dto.confirmedQuantity);
    const confirmedRoundedStock = Math.round(dto.confirmedQuantity);

    return this.prisma.$transaction(async (tx) => {
      if (note.inventoryItemId && note.logisticsLabel === ReturnLogisticsLabel.REUSABLE) {
        if (confirmedRoundedStock <= 0) {
          throw new BadRequestException('Confirmed quantity must be at least 1 when returning to stock');
        }
        await tx.inventoryItem.update({
          where: { id: note.inventoryItemId },
          data: { stock: { increment: confirmedRoundedStock } },
        });
      }

      if (note.inventoryItemId && note.logisticsLabel && note.logisticsLabel !== ReturnLogisticsLabel.REUSABLE) {
        await tx.returnNoteNonUsableRecord.upsert({
          where: { returnNoteId: note.id },
          update: { quantity: confirmedDecimal, label: note.logisticsLabel },
          create: { returnNoteId: note.id, quantity: confirmedDecimal, label: note.logisticsLabel },
        });
      }

      const updated = await tx.returnNote.update({
        where: { id },
        data: {
          confirmedQuantity: confirmedDecimal,
          storeComment: dto.storeComment?.trim() || null,
          storeCompletedAt: new Date(),
          status: ReturnNoteStatus.COMPLETED,
        },
      });

      await this.logAction(tx, id, ReturnNoteActionType.STORE_UPDATE, actor.id, dto.storeComment);
      return updated;
    });
  }

  private async generateReference() {
    const today = new Date();
    const refBase = today.toISOString().slice(0, 10).replace(/-/g, '');
    const count = await this.prisma.returnNote.count({
      where: {
        createdAt: {
          gte: new Date(`${refBase.slice(0, 4)}-${refBase.slice(4, 6)}-${refBase.slice(6)}T00:00:00.000Z`),
        },
      },
    });
    const seq = (count + 1).toString().padStart(3, '0');
    return `RN-${refBase}-${seq}`;
  }

  private async logAction(
    tx: Prisma.TransactionClient,
    returnNoteId: string,
    type: ReturnNoteActionType,
    performedById?: string,
    remarks?: string | null,
  ) {
    await tx.returnNoteActionLog.create({
      data: {
        returnNoteId,
        actionType: type,
        performedById: performedById || null,
        remarks: remarks?.trim() || null,
      },
    });
  }
}
