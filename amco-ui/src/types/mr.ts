// src/types/mr.ts
export type Role =
  | "Operations"
  | "WorkshopManager"
  | "OfficeManager"
  | "StoreKeeper"
  | "LogisticsOfficer"
  | "PlantManager"
  | "ProcurementOfficer"
  | "FinanceBudget"
  | "FinancePayment"
  | "DeputyCEO"
  | "CEO";

export type MRItem = {
  id: string;
  name: string;
  spec?: string;
  unit: string; // pcs, kg, m, box, etc
  qty: number;
  note?: string;
};

export type MRPriority = "Normal" | "Urgent" | "Critical";

export type MaterialRequest = {
  id: string;
  site: string;               // e.g. "Project A", "Workshop", "Head Office"
  department: string;         // e.g. "Operations", "Workshop", "Office Ops"
  requesterRole: Role;
  requesterName: string;
  requesterEmail: string;
  neededBy?: string;          // YYYY-MM-DD
  purpose?: string;
  priority: MRPriority;
  items: MRItem[];
  attachments?: string[];     // data URLs for quick demo; swap to URLs when you have backend
  status: "MR_SUBMITTED";     // first state
  createdAt: string;          // ISO
  history: Array<{ at: string; by: string; action: string }>;
};
