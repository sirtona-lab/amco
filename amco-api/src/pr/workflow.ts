// src/pr/workflow.ts
import { PRStage, Roles } from '@prisma/client';

export const NextRole: Record<PRStage, Roles | null> = {
  Draft:             'StoreKeeper',
  OfficeProcurement: 'LogisticsOfficer',
  InventoryManager:  null,
  LogisticsManager:  'FinanceBudget',
  FinanceOfficer:    'FinanceBudget',
  FinanceBudget:     'DeputyCEO',
  DeputyCEO:         'FieldProcurement',
  CEO:               'FieldProcurement',
  FieldProcurement:  'FinanceBudget',
  FinanceAdminReview:'FinancePayment',
  FinancePayment:    'LogisticsOfficer',
  StoreKeeper:       'InventoryManager',
  LogisticsOfficer:  'FinanceBudget',
  QualityAssurance:  null,
  GRN_Inventory:     null,
  Rejected:          null,
  ApprovedDone:      null,
};

export const StageRole: Record<PRStage, Roles | null> =
  Object.fromEntries(
    (Object.keys(NextRole) as PRStage[]).map((stage) => [stage, StageToRole(stage)])
  ) as Record<PRStage, Roles | null>;

function StageToRole(stage: PRStage): Roles | null {
  switch (stage) {
    case 'Draft': return 'StoreKeeper';
    case 'OfficeProcurement': return 'OfficeManager';
    case 'LogisticsManager': return 'LogisticsManager';
    case 'FinanceOfficer': return 'FinanceBudget';
    case 'InventoryManager': return 'InventoryManager';
    case 'StoreKeeper': return 'StoreKeeper';
    case 'LogisticsOfficer': return 'LogisticsOfficer';
    case 'FinanceBudget': return 'FinanceBudget';
    case 'DeputyCEO': return 'DeputyCEO';
    case 'CEO': return 'CEO';
    case 'FieldProcurement': return 'FieldProcurement';
    case 'FinanceAdminReview': return 'FinancePayment';
    case 'FinancePayment': return 'FinancePayment';
    case 'QualityAssurance': return 'LogisticsOfficer';
    default: return null;
  }
}
