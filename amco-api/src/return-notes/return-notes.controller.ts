import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards, UsePipes, ValidationPipe } from '@nestjs/common';
import { Roles as RequireRoles, RolesGuard } from '../auth/roles.decorator';
import { ReturnNotesService } from './return-notes.service';
import { CreateReturnNoteDto } from './dto/create-return-note.dto';
import { ListReturnNotesDto } from './dto/list-return-notes.dto';
import { LogisticsReviewDto } from './dto/logistics-review.dto';
import { StoreUpdateDto } from './dto/store-update.dto';

@Controller('return-notes')
@UseGuards(RolesGuard)
export class ReturnNotesController {
  constructor(private readonly service: ReturnNotesService) {}

  @Post()
  @RequireRoles('StoreKeeper', 'Operations', 'LogisticsOfficer', 'LogisticsManager', 'FieldProcurement', 'ProcurementOfficer')
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  create(@Body() dto: CreateReturnNoteDto, @Req() req: any) {
    return this.service.create(dto, req?.user);
  }

  @Get()
  @RequireRoles('StoreKeeper', 'LogisticsOfficer', 'LogisticsManager', 'InventoryManager', 'FinanceBudget', 'FinancePayment', 'ProcurementOfficer')
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  findAll(@Query() query: ListReturnNotesDto) {
    return this.service.findAll(query);
  }

  @Get(':id')
  @RequireRoles('StoreKeeper', 'LogisticsOfficer', 'LogisticsManager', 'InventoryManager', 'FinanceBudget', 'FinancePayment', 'ProcurementOfficer')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Patch(':id/logistics-review')
  @RequireRoles('LogisticsManager')
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  logisticsReview(@Param('id') id: string, @Body() dto: LogisticsReviewDto, @Req() req: any) {
    return this.service.logisticsReview(id, dto, req.user);
  }

  @Patch(':id/store-update')
  @RequireRoles('StoreKeeper')
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  storeUpdate(@Param('id') id: string, @Body() dto: StoreUpdateDto, @Req() req: any) {
    return this.service.storeUpdate(id, dto, req.user);
  }
}
