export type Role =
  | "ProcurementOfficer"
  | "PlantManager"
  | "SiteSupervisor"
  | "DeputyCEO"
  | "FinanceBudget"
  | "FinancePayment"
  | "CEO"
  | "LogisticsOfficer"
  | "StoreKeeper";

export const ROLES: Role[] = [
  "ProcurementOfficer",
  "PlantManager",
  "SiteSupervisor",
  "DeputyCEO",
  "FinanceBudget",
  "FinancePayment",
  "CEO",
  "LogisticsOfficer",
  "StoreKeeper",
];

export const TEAL = "#357482";
export const today = () => new Date().toISOString().slice(0,10);
export const fmt = (n:number)=>Number(n||0).toLocaleString("en-ET");
export const uid = () => Math.random().toString(36).slice(2,9);
