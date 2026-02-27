// src/pages/Inventory/lib/domain.ts
export type Availability = "In Stock" | "Partial" | "Out of Stock";
export type StatusKey =
  | "NeedIdentified" | "MRFRaised" | "ApprovedToStore" | "StockChecked" | "AvailabilitySet" | "SIVPrepared" | "Issued" | "CopiedToFin"
  | "VerifiedAgainstPO" | "DiscrepancyHandled" | "GRNPrepared" | "RecordedInStock"
  | "ReturnNote" | "DamageProcess" | "ReturnLabeled" | "ReturnCounted";

export type StockRequest = {
  id: string; reqNo: string; requester: string; department: "Operation" | "Office";
  items: Array<{ sku:string; name:string; qty:number; unit:string }>;
  status: Partial<Record<StatusKey, boolean>>;
  availability?: Availability; sivNo?: string; notes?: string; createdAt: string;
};

export type Receiving = {
  id: string; poNo: string; supplier: string;
  items: Array<{ sku:string; name:string; ordered:number; received:number; unit:string }>;
  discrepancy?: "Shortage"|"Damage"|"Wrong Item"|"None";
  status: Partial<Record<StatusKey, boolean>>; grnNo?: string; createdAt: string;
};

export type ReturnItem = {
  id: string; returnNo: string; from: string;
  items: Array<{ sku:string; name:string; qty:number; unit:string }>;
  label?: "Reusable"|"Damaged"|"Disposed"|"Scrap"|"Demolish"|"Fixed Asset"|"Missing";
  status: Partial<Record<StatusKey, boolean>>; createdAt: string;
};

export const today = () => new Date().toISOString().slice(0,10);

export const seedINV1 = (): StockRequest[] => [
  { id:"REQ-001", reqNo:"MRF-2025-0901", requester:"ENG-001", department:"Operation",
    items:[{ sku:"BRG-6204", name:"Bearing 6204", qty:12, unit:"pcs" },{ sku:"BLT-A42", name:"V-Belt A42", qty:5, unit:"pcs" }],
    status:{ NeedIdentified:true, MRFRaised:true, ApprovedToStore:true, StockChecked:true }, createdAt:today() },
  { id:"REQ-002", reqNo:"MRF-2025-0902", requester:"ENG-007", department:"Office",
    items:[{ sku:"PPR-A4", name:"A4 Paper", qty:20, unit:"ream" }], status:{ NeedIdentified:true, MRFRaised:true }, createdAt:today() },
];

export const seedINV2 = (): Receiving[] => [
  { id:"RCV-1001", poNo:"PO-2025-0102", supplier:"Vendor A",
    items:[{ sku:"BRG-6204", name:"Bearing 6204", ordered:12, received:12, unit:"pcs" },{ sku:"BLT-A42", name:"V-Belt A42", ordered:5, received:5, unit:"pcs" }],
    discrepancy:"None", status:{ VerifiedAgainstPO:true }, createdAt:today() },
  { id:"RCV-1002", poNo:"PO-2025-0110", supplier:"Vendor B",
    items:[{ sku:"OIL-15W40", name:"Engine Oil 15W40", ordered:10, received:8, unit:"ltr" }],
    discrepancy:"Shortage", status:{}, createdAt:today() },
];

export const seedRET = (): ReturnItem[] => [
  { id:"RET-5001", returnNo:"RTN-2025-0901", from:"Workshop",
    items:[{ sku:"BRG-6204", name:"Bearing 6204", qty:2, unit:"pcs" }],
    status:{ ReturnNote:true }, createdAt:today() },
];

// stages
export type Inv1Stage = "Need Identified" | "MRF Raised" | "Approved to Store" | "Stock Checked" | "Availability Set" | "SIV Prepared" | "Issued";
export type Inv2Stage = "Verified vs PO" | "Issue Reported" | "GRN Prepared" | "Recorded in Stock";
export type RetStage  = "Return Note" | "Damage Process" | "Labeled" | "Counted";
export const INV1_STAGES: Inv1Stage[] = ["Need Identified","MRF Raised","Approved to Store","Stock Checked","Availability Set","SIV Prepared","Issued"];
export const INV2_STAGES: Inv2Stage[] = ["Verified vs PO","Issue Reported","GRN Prepared","Recorded in Stock"];
export const RET_STAGES:  RetStage[]  = ["Return Note","Damage Process","Labeled","Counted"];

export const getInv1Stage = (r: StockRequest): Inv1Stage =>
  r.status.Issued ? "Issued" :
  r.status.SIVPrepared ? "SIV Prepared" :
  r.status.AvailabilitySet ? "Availability Set" :
  r.status.StockChecked ? "Stock Checked" :
  r.status.ApprovedToStore ? "Approved to Store" :
  r.status.MRFRaised ? "MRF Raised" : "Need Identified";

export const getInv2Stage = (r: Receiving): Inv2Stage =>
  r.status.RecordedInStock ? "Recorded in Stock" :
  r.status.GRNPrepared ? "GRN Prepared" :
  r.status.DiscrepancyHandled ? "Issue Reported" : "Verified vs PO";

export const getRetStage = (r: ReturnItem): RetStage =>
  r.status.ReturnCounted ? "Counted" :
  r.status.ReturnLabeled ? "Labeled" :
  r.status.DamageProcess ? "Damage Process" : "Return Note";
