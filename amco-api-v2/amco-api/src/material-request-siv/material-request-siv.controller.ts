import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { MaterialRequestSivService } from './material-request-siv.service';
import { Roles as RequireRoles, RolesGuard } from '../auth/roles.decorator';
import { CreateMaterialRequestFormDto } from './dto/create-mrf.dto';
import { ApproveMrfDto } from './dto/approve-mrf.dto';
import { MaterialRequestStatus, Roles } from '@prisma/client';
import { StockCheckDto } from './dto/stock-check.dto';
import { CreateSivDto } from './dto/create-siv.dto';
import { FinalizeSivDto } from './dto/finalize-siv.dto';

type AuthedUser = { id?: string; role?: Roles | 'SiteEngineer'; site?: string };

@Controller('material-request-forms')
@UseGuards(RolesGuard)
export class MaterialRequestSivController {
  constructor(private readonly service: MaterialRequestSivService) {}

  @Get()
  @RequireRoles(
    'StoreKeeper',
    'PlantManager',
    'DeputyCEO',
    'Operations',
    'SiteEngineer',
    'InventoryManager',
    'FinanceBudget',
    'FinancePayment',
  )
  list(@Query('status') status?: string) {
    const parsed = this.parseStatus(status);
    return this.service.list(parsed ?? undefined);
  }

  @Get(':id')
  @RequireRoles(
    'StoreKeeper',
    'PlantManager',
    'DeputyCEO',
    'Operations',
    'SiteEngineer',
    'InventoryManager',
    'FinanceBudget',
    'FinancePayment',
  )
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  @RequireRoles('SiteEngineer', 'Operations', 'PlantManager')
  create(@Body() dto: CreateMaterialRequestFormDto, @Req() req: Request) {
    return this.service.create(dto, req.user as AuthedUser);
  }

  @Post(':id/submit')
  @RequireRoles('SiteEngineer', 'Operations', 'PlantManager')
  submit(@Param('id') id: string, @Req() req: Request) {
    return this.service.submit(id, req.user as AuthedUser);
  }

  @Post(':id/approve')
  @RequireRoles('PlantManager', 'DeputyCEO')
  approve(
    @Param('id') id: string,
    @Body() dto: ApproveMrfDto,
    @Req() req: Request,
  ) {
    return this.service.approve(id, dto, req.user as AuthedUser);
  }

  @Post(':id/stock-check')
  @RequireRoles('StoreKeeper', 'InventoryManager')
  stockCheck(@Param('id') id: string, @Body() dto: StockCheckDto, @Req() req: Request) {
    return this.service.recordStockCheck(id, dto, req.user as AuthedUser);
  }

  @Post(':id/siv')
  @RequireRoles('StoreKeeper', 'InventoryManager')
  createSiv(
    @Param('id') id: string,
    @Body() dto: CreateSivDto,
    @Req() req: Request,
  ) {
    return this.service.createSiv(id, dto, req.user as AuthedUser);
  }

  @Post(':id/siv/:sivId/finalize')
  @RequireRoles('StoreKeeper', 'InventoryManager')
  finalizeSiv(
    @Param('id') id: string,
    @Param('sivId') sivId: string,
    @Body() dto: FinalizeSivDto,
    @Req() req: Request,
  ) {
    return this.service.finalizeSiv(id, sivId, dto, req.user as AuthedUser);
  }

  @Get('/sivs/list/all')
  @RequireRoles(
    'StoreKeeper',
    'InventoryManager',
    'PlantManager',
    'DeputyCEO',
    'FinanceBudget',
    'FinancePayment',
    'Operations',
    'SiteEngineer',
  )
  listSivs() {
    return this.service.listSivs();
  }

  @Get('/sivs/:sivId')
  @RequireRoles(
    'StoreKeeper',
    'InventoryManager',
    'PlantManager',
    'DeputyCEO',
    'FinanceBudget',
    'FinancePayment',
    'Operations',
    'SiteEngineer',
  )
  getSiv(@Param('sivId') sivId: string) {
    return this.service.getSiv(sivId);
  }

  @Post('/sivs/:sivId/resend')
  @RequireRoles('StoreKeeper', 'InventoryManager')
  resend(
    @Param('sivId') sivId: string,
    @Body() dto: { notifyFinance?: boolean; notifyDepartment?: boolean },
    @Req() req: Request,
  ) {
    return this.service.resendDistribution(sivId, dto ?? {}, req.user as AuthedUser);
  }

  private parseStatus(value?: string): MaterialRequestStatus | null {
    if (!value) return null;
    const match = Object.values(MaterialRequestStatus).find((s) => s === value);
    return match ?? null;
  }
}
