import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { InventoryService } from './inventory.service';
import { CreateInventoryMovementDto } from './dto/create-inventory-movement.dto';
import { UpdateInventoryMovementDto } from './dto/update-inventory-movement.dto';

@Controller('inventory/movements')
export class InventoryMovementController {
  constructor(private readonly service: InventoryService) {}

  @Get()
  list(
    @Query('q') q?: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('department') department?: string,
    @Query('itemId') itemId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('take') take?: string,
  ) {
    return this.service.listMovements({
      q: q?.trim() || undefined,
      type: type?.trim() || undefined,
      status: status?.trim() || undefined,
      department: department?.trim() || undefined,
      itemId: itemId?.trim() || undefined,
      from: from?.trim() || undefined,
      to: to?.trim() || undefined,
      take: take ? Number(take) : undefined,
    });
  }

  @Post()
  create(@Body() dto: CreateInventoryMovementDto) {
    return this.service.createMovement(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateInventoryMovementDto) {
    return this.service.updateMovement(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.removeMovement(id);
  }
}
