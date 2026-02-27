import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { MaterialRequestService } from './material-request.service';
import { CreateMaterialRequestDto } from './dto/create-material-request.dto';
import { MaterialRequestActionDto } from './dto/material-request-action.dto';
import { Roles as RequireRoles, RolesGuard } from 'src/auth/roles.decorator';
import type { Request } from 'express';
import { MaterialRequestStage, Roles } from '@prisma/client';
import { UpdateMaterialRequestDto } from './dto/update-material-request.dto';

type AuthedUser = { id: string; role: Roles | 'SiteEngineer'; site?: string };

@Controller('material-requests')
@UseGuards(RolesGuard)
export class MaterialRequestController {
  constructor(private readonly service: MaterialRequestService) {}

  @Get()
  @RequireRoles(
    'StoreKeeper',
    'LogisticsManager',
    'LogisticsOfficer',
    'PlantManager',
    'Operations',
    'ProcurementOfficer',
    'InventoryManager',
    'LogisticsManager',
    'LogisticsOfficer',
    'FinanceBudget',
    'FinancePayment',
    'DeputyCEO',
    'CEO',
    'SiteEngineer',
  )
  findAll(
    @Query('stage') stage?: string,
    @Query('includeClosed') includeClosed?: string,
  ) {
    const parsedStage = stage ? this.parseStage(stage) : null;
    const params: { stage?: MaterialRequestStage; includeClosed?: boolean } = {};
    if (parsedStage) params.stage = parsedStage;
    if (includeClosed === 'true') params.includeClosed = true;
    return this.service.findAll(params);
  }

  @Get(':id')
  @RequireRoles(
    'StoreKeeper',
    'LogisticsManager',
    'PlantManager',
    'Operations',
    'ProcurementOfficer',
    'InventoryManager',
    'LogisticsManager',
    'FinanceBudget',
    'FinancePayment',
    'DeputyCEO',
    'CEO',
    'SiteEngineer',
  )
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  @RequireRoles('SiteEngineer', 'PlantManager')
  create(@Body() dto: CreateMaterialRequestDto, @Req() req: Request) {
    return this.service.create(dto, req.user as AuthedUser);
  }

  @Post(':id/actions')
  @RequireRoles(
    'StoreKeeper',
    'LogisticsManager',
    'LogisticsOfficer',
    'Operations',
    'PlantManager',
    'InventoryManager',
    'LogisticsManager',
    'SiteEngineer',
  )
  action(
    @Param('id') id: string,
    @Body() dto: MaterialRequestActionDto,
    @Req() req: Request,
  ) {
    return this.service.performAction(id, dto, req.user as AuthedUser);
  }

  @Patch(':id')
  @RequireRoles('PlantManager')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateMaterialRequestDto,
    @Req() req: Request,
  ) {
    return this.service.update(id, dto, req.user as AuthedUser);
  }

  private parseStage(value: string): MaterialRequestStage | null {
    const match = Object.values(MaterialRequestStage).find((s) => s === value);
    return match ?? null;
  }
}
