export type Role =
  | "Operations"
  | "StoreKeeper"
  | "LogisticsOfficer"
  | "PlantManager"
  | "ProcurementOfficer"
  | "DeputyCEO"
  | "CEO"
  | "FinanceBudget"
  | "FieldProcurement"
  | "FinancePayment"
  | "QualityAssurance"
  | "InventoryManager"
  | "LogisticsManager"
  | "SiteManager"
  | "WorkshopManager"
  | "OfficeManager"
  | "SiteEngineer";

export type MRStatus =
  | "MR_SUBMITTED"
  | "STORE_TRIAGED_OK"
  | "STORE_TRIAGED_PARTIAL"
  | "STORE_TRIAGED_OUT"
  | "ESCALATED_TO_PR";

export type MaterialRequest = {
  id: string;
  site: string;
  requester: string;
  createdAt: string;
  items: { name: string; qty: number; unit: string }[];
  status: MRStatus;
  history: { at: string; by: Role | string; action: string }[];
};

/** Very lightweight PR model (add fields as your UI grows) */
export type PRStatus =
  | "PR_RAISED"
  | "PLANT_APPROVED"
  | "PROC_ESTIMATED"
  | "DCEO_APPROVED"
  | "CEO_APPROVED"
  | "FIN_BUDGET_OK"
  | "FIN_BUDGET_REVIEW"
  | "FIN_FINAL_APPROVED"
  | "PURCHASED"
  | "QA_PASS"
  | "QA_FAIL"
  | "GRN_CREATED"
  | "INVENTORY_POSTED"
  | "PAID";

export type PurchaseRequest = {
  id: string;
  fromMr?: string;
  site?: string;
  poNo?: string;
  vendor?: string;
  createdAt: string;
  items: { name: string; qty: number; unit: string }[];
  status: PRStatus;
  history: { at: string; by: Role | string; action: string }[];
};

export type WorkflowState = {
  mrs: Record<string, MaterialRequest>;
  prs: Record<string, PurchaseRequest>;
  qas: Record<string, any>;
  grns: Record<string, any>;
  inv: Record<string, any>;
  pays: Record<string, any>;
  notifications: { id: string; at: string; text: string; to?: Role[] }[];
};
