import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { VendorService } from './vendor.service';
import { CreateVendorDto } from './dto/create-vendor.dto';
import { UpdateVendorDto } from './dto/update-vendor.dto';
import { Roles as RequireRoles, RolesGuard } from '../auth/roles.decorator';

@Controller('vendors')
@UseGuards(RolesGuard)
export class VendorController {
  constructor(private readonly vendorService: VendorService) {}

  @Get()
  @RequireRoles('ProcurementOfficer', 'FieldProcurement', 'InventoryManager', 'StoreKeeper', 'LogisticsManager', 'LogisticsOfficer', 'PlantManager')
  findAll(@Query('q') q?: string) {
    return this.vendorService.findAll({ q: q?.trim() || undefined });
  }

  @Get(':id')
  @RequireRoles('ProcurementOfficer', 'FieldProcurement', 'InventoryManager', 'StoreKeeper', 'LogisticsManager', 'LogisticsOfficer', 'PlantManager')
  findOne(@Param('id') id: string) {
    return this.vendorService.findOne(id);
  }

  @Post()
  @RequireRoles('ProcurementOfficer', 'FieldProcurement', 'LogisticsManager', 'LogisticsOfficer')
  create(@Body() dto: CreateVendorDto) {
    return this.vendorService.create(dto);
  }

  @Patch(':id')
  @RequireRoles('ProcurementOfficer', 'FieldProcurement', 'LogisticsManager', 'LogisticsOfficer')
  update(@Param('id') id: string, @Body() dto: UpdateVendorDto) {
    return this.vendorService.update(id, dto);
  }

  @Delete(':id')
  @RequireRoles('ProcurementOfficer', 'FieldProcurement', 'LogisticsManager', 'LogisticsOfficer')
  remove(@Param('id') id: string) {
    return this.vendorService.remove(id);
  }
}
