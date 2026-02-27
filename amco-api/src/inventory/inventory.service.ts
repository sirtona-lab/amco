// src/inventory/inventory.service.ts
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { CreateInventoryItemDto } from './dto/create-inventory-item.dto';
import { UpdateInventoryItemDto } from './dto/update-inventory-item.dto';
import type { Express } from 'express';
import { join, extname } from 'path';
import { promises as fsp } from 'fs';
import { CreateInventoryMovementDto } from './dto/create-inventory-movement.dto';
import { UpdateInventoryMovementDto } from './dto/update-inventory-movement.dto';

type LatestPricingSnapshot = {
  estimatedUnitPrice: number | null;
  estimatedAt: string | null;
  estimatedFrom: string | null;
  actualUnitPrice: number | null;
  actualAt: string | null;
  actualFrom: string | null;
};

@Injectable()
export class InventoryService {
  constructor(private prisma: PrismaService) {}

  private movementsBackfilled = false;

  private serializeItem<T extends { lastPurchasePrice?: any }>(
    item: T,
    latest?: LatestPricingSnapshot | null,
  ) {
    return {
      ...item,
      lastPurchasePrice: this.toNumber(item.lastPurchasePrice ?? null),
      latestPricing: latest ?? null,
    } as T & { lastPurchasePrice: number | null; latestPricing: LatestPricingSnapshot | null };
  }

  private toNumber(value: Prisma.Decimal | number | null | undefined): number | null {
    if (value === null || value === undefined) return null;
    if (value instanceof Prisma.Decimal) return value.toNumber();
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
  }

  private toDecimal(value: number | null | undefined): Prisma.Decimal | null {
    if (value === null || value === undefined) return null;
    if (!Number.isFinite(value)) return null;
    return new Prisma.Decimal(value);
  }

  private serializeMovement<T extends { qtyIn?: any; qtyOut?: any; balance?: any; item?: any; date: Date }>(
    movement: T,
  ) {
    const { item, ...rest } = movement as any;
    return {
      ...rest,
      date: movement.date.toISOString(),
      qtyIn: this.toNumber(movement.qtyIn) ?? 0,
      qtyOut: this.toNumber(movement.qtyOut) ?? 0,
      balance: this.toNumber(movement.balance),
      item: item
        ? {
            id: item.id,
            code: item.code,
            nameAm: item.nameAm,
            nameEn: item.nameEn,
            unitEn: item.unitEn,
            unitAm: item.unitAm,
            stock: item.stock,
          }
        : null,
    };
  }

  private emptyPricing(): LatestPricingSnapshot {
    return {
      estimatedUnitPrice: null,
      estimatedAt: null,
      estimatedFrom: null,
      actualUnitPrice: null,
      actualAt: null,
      actualFrom: null,
    };
  }

  private async loadLatestPricing(itemIds: string[]): Promise<Map<string, LatestPricingSnapshot>> {
    const map = new Map<string, LatestPricingSnapshot>();
    if (!itemIds.length) return map;

    const [estimatedRows, actualRows] = await Promise.all([
      this.prisma.pRLine.findMany({
        where: { inventoryItemId: { in: itemIds }, estimatedUnitPrice: { not: null } },
        orderBy: [
          { inventoryItemId: 'asc' },
          { updatedAt: 'desc' },
          { createdAt: 'desc' },
        ],
        select: {
          inventoryItemId: true,
          estimatedUnitPrice: true,
          updatedAt: true,
          createdAt: true,
          pr: { select: { refNo: true } },
        },
      }),
      this.prisma.pRLine.findMany({
        where: { inventoryItemId: { in: itemIds }, actualUnitPrice: { not: null } },
        orderBy: [
          { inventoryItemId: 'asc' },
          { updatedAt: 'desc' },
          { createdAt: 'desc' },
        ],
        select: {
          inventoryItemId: true,
          actualUnitPrice: true,
          updatedAt: true,
          createdAt: true,
          pr: { select: { refNo: true } },
        },
      }),
    ]);

    const ensureEntry = (id: string) => {
      const existing = map.get(id);
      if (existing) return existing;
      const fresh = this.emptyPricing();
      map.set(id, fresh);
      return fresh;
    };

    for (const row of estimatedRows) {
      if (!row.inventoryItemId) continue;
      const entry = ensureEntry(row.inventoryItemId);
      if (entry.estimatedUnitPrice != null) continue;
      entry.estimatedUnitPrice = this.toNumber(row.estimatedUnitPrice);
      entry.estimatedAt = row.updatedAt?.toISOString() ?? row.createdAt?.toISOString() ?? null;
      entry.estimatedFrom = row.pr?.refNo ?? null;
    }

    for (const row of actualRows) {
      if (!row.inventoryItemId) continue;
      const entry = ensureEntry(row.inventoryItemId);
      if (entry.actualUnitPrice != null) continue;
      entry.actualUnitPrice = this.toNumber(row.actualUnitPrice);
      entry.actualAt = row.updatedAt?.toISOString() ?? row.createdAt?.toISOString() ?? null;
      entry.actualFrom = row.pr?.refNo ?? null;
    }

    return map;
  }

  // CREATE
  async create(dto: CreateInventoryItemDto) {
    const count = await this.prisma.inventoryItem.count(); // ok for light usage
    const code = `AMCO-ITEM-${count + 1}`;

    const created = await this.prisma.inventoryItem.create({
      data: {
        code,
        nameAm: dto.nameAm,
        nameEn: dto.nameEn ?? null,
        status: dto.status?.trim() || null,
        isNew: dto.isNew ?? false,
        category: dto.category ?? null,
        unitEn: dto.unitEn,
        unitAm: dto.unitAm ?? '',
        minQty: dto.minQty ?? null,
        openingQty: dto.openingQty ?? null,
        stock: dto.stock ?? dto.openingQty ?? 0,
        lastPurchasePrice: this.toDecimal(dto.lastPurchasePrice) ?? null,
        location: dto.location ?? dto.locationEnum ?? null,
        locationEnum: dto.locationEnum ?? null,
        notes: dto.notes ?? null,
        imageUrl: dto.imageUrl ?? null,
      },
    });
    return this.serializeItem(created);
  }

  // LIST (safe version without QueryMode dependency)
  async findAll(q?: string) {
    const query = q?.trim();

    const orClauses: Prisma.InventoryItemWhereInput[] = query
      ? [
          { nameAm: { contains: query } },
          { nameEn: { contains: query } },
          { unitEn: { contains: query } },
          { unitAm: { contains: query } },
        ]
      : [];

    const where: Prisma.InventoryItemWhereInput = query
      ? { AND: [{ deletedAt: { equals: null } }, { OR: orClauses }] }
      : { deletedAt: { equals: null } };

    const items = await this.prisma.inventoryItem.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
    const latestPricing = await this.loadLatestPricing(items.map((it) => it.id));
    return items.map((it) => this.serializeItem(it, latestPricing.get(it.id) ?? null));
  }

  // VIEW ONE
  async findOne(id: string) {
    const item = await this.prisma.inventoryItem.findFirst({
      where: { id, deletedAt: { equals: null } },
    });
    if (!item) throw new NotFoundException('Item not found');
    const latestPricing = await this.loadLatestPricing([id]);
    return this.serializeItem(item, latestPricing.get(id) ?? null);
  }

  // UPDATE
  async update(id: string, dto: UpdateInventoryItemDto) {
    // ensure exists (throws if not)
    await this.findOne(id);
    const data: Prisma.InventoryItemUpdateInput = {};

    if (dto.nameAm !== undefined) data.nameAm = dto.nameAm;
    if (dto.nameEn !== undefined) data.nameEn = dto.nameEn;
    if (dto.unitEn !== undefined) data.unitEn = dto.unitEn;
    if (dto.unitAm !== undefined) data.unitAm = dto.unitAm;
    if (dto.status !== undefined) data.status = dto.status?.trim() || null;
    if (typeof dto.isNew === 'boolean') data.isNew = dto.isNew;
    if (dto.minQty !== undefined) data.minQty = dto.minQty;
    if (dto.openingQty !== undefined) data.openingQty = dto.openingQty;
    if (dto.stock !== undefined) data.stock = dto.stock;
    if (dto.location !== undefined) {
      data.location = dto.location;
    } else if (dto.locationEnum !== undefined) {
      data.location = dto.locationEnum ?? null;
    }
    if (dto.locationEnum !== undefined) data.locationEnum = dto.locationEnum;
    if (dto.notes !== undefined) data.notes = dto.notes;
    if (dto.imageUrl !== undefined) data.imageUrl = dto.imageUrl;
    if (dto.lastPurchasePrice !== undefined) data.lastPurchasePrice = this.toDecimal(dto.lastPurchasePrice);
    if (dto.category !== undefined) data.category = dto.category;

    const updated = await this.prisma.inventoryItem.update({
      where: { id },
      data,
    });
    return this.serializeItem(updated);
  }

  // DELETE (soft)
  async remove(id: string) {
    await this.findOne(id);
    return this.prisma.inventoryItem.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  async uploadImage(file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    const mime = file.mimetype ?? '';
    if (!/^image\/(jpeg|jpg|png|gif|webp)$/i.test(mime)) {
      throw new BadRequestException('Only JPEG, PNG, GIF or WEBP images are allowed');
    }

    const extension = extname(file.originalname || file.filename || '').slice(1).toLowerCase();
    if (extension && !['jpeg', 'jpg', 'png', 'gif', 'webp'].includes(extension)) {
      throw new BadRequestException('Unsupported image format');
    }

    const uploadsRoot = join(process.cwd(), 'uploads', 'inventory');
    await fsp.mkdir(uploadsRoot, { recursive: true });

    const inputPath =
      (file as any).path ||
      (((file as any).destination && file.filename)
        ? join((file as any).destination, file.filename)
        : undefined);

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

    const url = `/uploads/inventory/${newName}`;

    return {
      url,
      filename: newName,
      original: file.originalname ?? newName,
      mimeType: file.mimetype ?? 'application/octet-stream',
      size: file.size ?? 0,
    };
  }

  // --- Movements ---
  async listMovements(params: {
    q?: string;
    type?: string;
    status?: string;
    department?: string;
    itemId?: string;
    from?: string;
    to?: string;
    take?: number;
  }) {
    if (!this.movementsBackfilled) {
      await this.backfillHistoricalMovements();
      this.movementsBackfilled = true;
    }

    const where: Prisma.InventoryMovementWhereInput = {};

    if (params.type) where.type = params.type;
    if (params.status) where.status = params.status;
    if (params.department) where.department = params.department;
    if (params.itemId) where.itemId = params.itemId;

    if (params.q?.trim()) {
      const search = params.q.trim();
      where.OR = [
        { reference: { contains: search, mode: 'insensitive' } },
        { sku: { contains: search, mode: 'insensitive' } },
        { name: { contains: search, mode: 'insensitive' } },
        { bin: { contains: search, mode: 'insensitive' } },
      ];
    }

    const dateFilter: Prisma.DateTimeFilter = {};
    if (params.from) {
      const parsed = new Date(params.from);
      if (!Number.isNaN(parsed.getTime())) {
        dateFilter.gte = parsed;
      }
    }
    if (params.to) {
      const parsed = new Date(params.to);
      if (!Number.isNaN(parsed.getTime())) {
        dateFilter.lte = parsed;
      }
    }
    if (Object.keys(dateFilter).length) where.date = dateFilter;

    const take = params.take && Number.isFinite(params.take) ? Math.min(Math.max(params.take, 1), 500) : undefined;

    const rows = await this.prisma.inventoryMovement.findMany({
      where,
      include: { item: true },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take,
    });
    return rows.map((row) => this.serializeMovement(row));
  }

  async createMovement(dto: CreateInventoryMovementDto) {
    const qtyIn = dto.qtyIn != null ? Number(dto.qtyIn) : null;
    const qtyOut = dto.qtyOut != null ? Number(dto.qtyOut) : null;
    if ((!qtyIn || qtyIn <= 0) && (!qtyOut || qtyOut <= 0)) {
      throw new BadRequestException('Provide quantity in or out greater than zero');
    }

    let item: { id: string; code: string | null; nameAm: string; nameEn: string | null; unitEn: string; unitAm: string } | null = null;
    if (dto.itemId) {
      item = await this.prisma.inventoryItem.findUnique({
        where: { id: dto.itemId },
        select: { id: true, code: true, nameAm: true, nameEn: true, unitEn: true, unitAm: true },
      });
      if (!item) throw new BadRequestException('Linked inventory item not found');
    }

    const resolvedName = dto.name?.trim() || item?.nameEn || item?.nameAm;
    if (!resolvedName) throw new BadRequestException('Movement name is required');

    const data: Prisma.InventoryMovementCreateInput = {
      type: dto.type.trim(),
      name: resolvedName,
      department: dto.department?.trim() || null,
      reference: dto.reference?.trim() || null,
      sku: dto.sku?.trim() || item?.code || null,
      bin: dto.bin?.trim() || null,
      qtyIn: this.toDecimal(qtyIn),
      qtyOut: this.toDecimal(qtyOut),
      balance: this.toDecimal(dto.balance ?? null),
      status: dto.status?.trim() || null,
      date: dto.date ? new Date(dto.date) : undefined,
      item: item ? { connect: { id: item.id } } : undefined,
    };

    const created = await this.prisma.inventoryMovement.create({
      data,
      include: { item: true },
    });
    const movement = this.serializeMovement(created);
    if ((movement.type ?? '').toLowerCase() === 'issue') {
      await this.ensureSivForReference(movement.reference?.trim() || null, movement);
    }
    return movement;
  }

  async updateMovement(id: string, dto: UpdateInventoryMovementDto) {
    const existing = await this.prisma.inventoryMovement.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Movement not found');

    const data: Prisma.InventoryMovementUpdateInput = {};

    if (dto.type !== undefined) data.type = dto.type.trim();
    if (dto.department !== undefined) data.department = dto.department?.trim() || null;
    if (dto.reference !== undefined) data.reference = dto.reference?.trim() || null;
    if (dto.sku !== undefined) data.sku = dto.sku?.trim() || null;
    if (dto.name !== undefined) {
      const name = dto.name.trim();
      if (!name) throw new BadRequestException('Movement name cannot be empty');
      data.name = name;
    }
    if (dto.bin !== undefined) data.bin = dto.bin?.trim() || null;
    if (dto.status !== undefined) data.status = dto.status?.trim() || null;
    if (dto.date !== undefined) {
      if (!dto.date) {
        throw new BadRequestException('Date is required');
      }
      const parsed = new Date(dto.date);
      if (Number.isNaN(parsed.getTime())) {
        throw new BadRequestException('Invalid date value');
      }
      data.date = parsed;
    }
    if (dto.qtyIn !== undefined) data.qtyIn = this.toDecimal(dto.qtyIn);
    if (dto.qtyOut !== undefined) data.qtyOut = this.toDecimal(dto.qtyOut);
    if (dto.balance !== undefined) data.balance = this.toDecimal(dto.balance);

    if (dto.itemId !== undefined) {
      if (!dto.itemId) {
        data.item = { disconnect: true };
      } else {
        const item = await this.prisma.inventoryItem.findUnique({
          where: { id: dto.itemId },
          select: { id: true },
        });
        if (!item) throw new BadRequestException('Linked inventory item not found');
        data.item = { connect: { id: item.id } };
      }
    }

    const updated = await this.prisma.inventoryMovement.update({
      where: { id },
      data,
      include: { item: true },
    });
    return this.serializeMovement(updated);
  }

  private generateSivCode(date = new Date()): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const suffix = Math.random().toString(36).slice(-4).toUpperCase();
    return `SIV-${year}${month}${day}-${suffix}`;
  }

  private async ensureSivForReference(
    reference: string | null,
    movement: { department?: string | null },
  ) {
    if (!reference) return;
    const rows = await this.prisma.$queryRawUnsafe<
      { id: string; sivNo: string | null; sivIssuedAt: Date | null; sivIssuedBy: string | null; site: string | null }[]
    >(
      `SELECT "id","sivNo","sivIssuedAt","sivIssuedBy","site"
       FROM "MaterialRequest"
       WHERE "refNo" = $1
       LIMIT 1`,
      reference,
    );
    const mr = rows?.[0];
    if (!mr || (mr.sivNo && mr.sivIssuedAt && mr.sivIssuedBy)) return;

    const sivNo = mr.sivNo ?? this.generateSivCode();
    const issuedAt = mr.sivIssuedAt ?? new Date();
    const issuedBy = mr.sivIssuedBy ?? movement.department ?? mr.site ?? 'Inventory';

    await this.prisma.$executeRawUnsafe(
      `UPDATE "MaterialRequest" SET "sivNo" = $1, "sivIssuedAt" = $2, "sivIssuedBy" = $3 WHERE "id" = $4`,
      sivNo,
      issuedAt,
      issuedBy,
      mr.id,
    );
  }

  async removeMovement(id: string) {
    const existing = await this.prisma.inventoryMovement.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Movement not found');
    await this.prisma.inventoryMovement.delete({ where: { id } });
    return { success: true };
  }

  private parseReceiptComment(comment?: string | null) {
    if (!comment) return [];
    const segment = comment
      .split('|')
      .map((part) => part.trim())
      .find((part) => part.startsWith('Inventory updated:'));
    if (!segment) return [];
    const payload = segment.replace('Inventory updated:', '').trim();
    if (!payload) return [];
    return payload.split(',').map((entry) => {
      const [rawName, rest] = entry.split(':').map((part) => part.trim());
      const match = rest?.match(/\+([\d.]+)/);
      const qty = match ? Number(match[1]) : null;
      const unitMatch = rest?.replace(match?.[0] ?? '', '').trim();
      return {
        name: rawName,
        quantity: qty,
        unit: unitMatch || null,
      };
    });
  }

  private async backfillHistoricalMovements() {
    const approvalsDelegate = 'prApproval' in this.prisma ? this.prisma.prApproval : (this.prisma as any).pRApproval;
    if (!approvalsDelegate?.findMany) return;

    const approvals = await approvalsDelegate.findMany({
      where: { action: 'grn-recorded' },
      include: {
        pr: {
          select: {
            refNo: true,
            materialRequest: {
              select: {
                site: true,
                items: {
                  select: {
                    id: true,
                    name: true,
                    inventoryItemId: true,
                    inventoryItem: {
                      select: { id: true, code: true, nameAm: true, nameEn: true, stock: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    for (const approval of approvals ?? []) {
      const pr = approval.pr;
      if (!pr || !pr.materialRequest) continue;
      const reference = pr.refNo;
      const existing = await this.prisma.inventoryMovement.count({
        where: { reference, type: 'Receipt' },
      });
      if (existing > 0) continue;

      const entries = this.parseReceiptComment(approval.comment);
      if (!entries.length) continue;

      for (const entry of entries) {
        if (!entry.quantity || entry.quantity <= 0) continue;
        const matchedItem = pr.materialRequest.items.find((it) => it.name === entry.name);
        const inventoryItem = matchedItem?.inventoryItem;

        await this.prisma.inventoryMovement.create({
          data: {
            type: 'Receipt',
            department: pr.materialRequest.site ?? null,
            reference,
            name: inventoryItem?.nameEn ?? inventoryItem?.nameAm ?? entry.name,
            sku: inventoryItem?.code ?? null,
            qtyIn: new Prisma.Decimal(entry.quantity),
            qtyOut: null,
            balance: inventoryItem?.stock != null ? new Prisma.Decimal(inventoryItem.stock) : null,
            status: 'Posted',
            date: approval.createdAt ?? new Date(),
            item: inventoryItem ? { connect: { id: inventoryItem.id } } : undefined,
          },
        });
      }
    }
  }
}
