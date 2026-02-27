import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { CreateVendorDto } from './dto/create-vendor.dto';
import { UpdateVendorDto } from './dto/update-vendor.dto';

@Injectable()
export class VendorService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(params?: { q?: string }) {
    const where = params?.q
      ? {
          OR: [
            { name: { contains: params.q, mode: 'insensitive' as const } },
            { contactName: { contains: params.q, mode: 'insensitive' as const } },
            { email: { contains: params.q, mode: 'insensitive' as const } },
            { phone: { contains: params.q, mode: 'insensitive' as const } },
            { category: { contains: params.q, mode: 'insensitive' as const } },
          ],
        }
      : undefined;

    return this.prisma.vendor.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const vendor = await this.prisma.vendor.findUnique({ where: { id } });
    if (!vendor) throw new NotFoundException('Vendor not found');
    return vendor;
  }

  async create(dto: CreateVendorDto) {
    return this.prisma.vendor.create({
      data: {
        name: dto.name.trim(),
        contactName: dto.contactName?.trim() || null,
        email: dto.email?.trim() || null,
        phone: dto.phone?.trim() || null,
        address: dto.address?.trim() || null,
        category: dto.category?.trim() || null,
        status: dto.status?.trim() || null,
        notes: dto.notes?.trim() || null,
        bankName: dto.bankName?.trim() || null,
        bankAccount: dto.bankAccount?.trim() || null,
      },
    });
  }

  async update(id: string, dto: UpdateVendorDto) {
    await this.ensureExists(id);
    return this.prisma.vendor.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        contactName: dto.contactName?.trim() ?? undefined,
        email: dto.email?.trim() ?? undefined,
        phone: dto.phone?.trim() ?? undefined,
        address: dto.address?.trim() ?? undefined,
        category: dto.category?.trim() ?? undefined,
        status: dto.status?.trim() ?? undefined,
        notes: dto.notes?.trim() ?? undefined,
        bankName: dto.bankName?.trim() ?? undefined,
        bankAccount: dto.bankAccount?.trim() ?? undefined,
        updatedAt: new Date(),
      },
    });
  }

  async remove(id: string) {
    await this.ensureExists(id);
    await this.prisma.vendor.delete({ where: { id } });
    return { success: true };
  }

  private async ensureExists(id: string) {
    const existing = await this.prisma.vendor.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Vendor not found');
    return existing;
  }
}
