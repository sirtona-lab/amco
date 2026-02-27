import { now, uid } from "./utils";
import type {
  Role,
  WorkflowState,
  PurchaseRequest,
} from "./types";

/* ------------------------------ MR events ------------------------------- */

export type MREvent =
  | { type: "STORE_TRIAGE"; by: Role; balance: "OK" | "OUT" | "PARTIAL" }
  | { type: "ESCALATE_TO_PR"; by: Role };

export function applyMR(state: WorkflowState, mrId: string, ev: MREvent): WorkflowState {
  const mr = state.mrs[mrId];
  if (!mr) return state;

  const clone = structuredClone(state) as WorkflowState;
  const target = clone.mrs[mrId];

  const push = (action: string, by: Role | string) =>
    target.history.push({ at: now(), by, action });

  switch (ev.type) {
    case "STORE_TRIAGE": {
      if (ev.balance === "OK") target.status = "STORE_TRIAGED_OK";
      else if (ev.balance === "OUT") target.status = "STORE_TRIAGED_OUT";
      else target.status = "STORE_TRIAGED_PARTIAL";
      push(`Store triage: ${ev.balance}`, ev.by);
      break;
    }
    case "ESCALATE_TO_PR": {
      target.status = "ESCALATED_TO_PR";
      push("Escalated to PR", ev.by);

      // Create a PR if absent
      const prId = uid("PR");
      const pr: PurchaseRequest = {
        id: prId,
        fromMr: mrId,
        site: mr.site,
        createdAt: now(),
        items: mr.items.map(i => ({ ...i })),
        status: "PR_RAISED",
        history: [{ at: now(), by: ev.by, action: "PR Raised from MR" }],
      };
      clone.prs[prId] = pr;

      // optional: notify procurement
      clone.notifications.push({
        id: uid("NTF"),
        at: now(),
        text: `New PR ${prId} raised from ${mrId}`,
        to: ["ProcurementOfficer"],
      });
      break;
    }
  }
  return clone;
}

/* ------------------------------ PR events ------------------------------- */

export type PREvent =
  | { type: "PLANT_APPROVE_PR"; by: Role }
  | { type: "PROCURE_ESTIMATE"; by: Role; vendor: string; poNo: string }
  | { type: "DCEO_APPROVE"; by: Role }
  | { type: "CEO_APPROVE"; by: Role }
  | { type: "FINANCE_BUDGET_CHECK"; by: Role; ok: boolean; note?: string; escalate?: boolean }
  | { type: "FINANCE_FINAL_APPROVE"; by: Role }
  | { type: "FIELD_PURCHASE"; by: Role }
  | { type: "QA_RESULT"; by: Role; result: "PASS" | "FAIL"; remarks?: string }
  | { type: "CREATE_GRN"; by: Role; grnNo: string }
  | { type: "POST_INVENTORY"; by: Role; warehouse: string }
  | { type: "FINANCE_PAY"; by: Role; amount?: number; method?: "Bank" | "Cheque" | "Cash" };

export function applyPR(state: WorkflowState, prId: string, ev: PREvent): WorkflowState {
  const pr = state.prs[prId];
  if (!pr) return state;

  const clone = structuredClone(state) as WorkflowState;
  const target = clone.prs[prId];

  const push = (action: string, by: Role | string) =>
    target.history.push({ at: now(), by, action });

  switch (ev.type) {
    case "PLANT_APPROVE_PR":
      target.status = "PLANT_APPROVED";
      push("Plant approved PR", ev.by);
      break;

    case "PROCURE_ESTIMATE":
      target.status = "PROC_ESTIMATED";
      target.vendor = ev.vendor;
      target.poNo = ev.poNo;
      push(`Procurement estimated. Vendor: ${ev.vendor} | PO: ${ev.poNo}`, ev.by);
      break;

    case "DCEO_APPROVE":
      target.status = "DCEO_APPROVED";
      push("DCEO approved", ev.by);
      break;

    case "CEO_APPROVE":
      target.status = "CEO_APPROVED";
      push("CEO approved", ev.by);
      break;

    case "FINANCE_BUDGET_CHECK":
      if (ev.ok) {
        target.status = "FIN_BUDGET_OK";
        push("Finance budget OK", ev.by);
      } else {
        target.status = "FIN_BUDGET_REVIEW";
        push(`Finance budget review: ${ev.note ?? ""}`, ev.by);
      }
      break;

    case "FINANCE_FINAL_APPROVE":
      target.status = "FIN_FINAL_APPROVED";
      push("Finance final approval", ev.by);
      break;

    case "FIELD_PURCHASE":
      target.status = "PURCHASED";
      push("Field procurement purchased items", ev.by);
      break;

    case "QA_RESULT":
      if (ev.result === "PASS") {
        target.status = "QA_PASS";
        push("QA passed", ev.by);
      } else {
        target.status = "QA_FAIL";
        push(`QA failed${ev.remarks ? `: ${ev.remarks}` : ""}`, ev.by);
      }
      break;

    case "CREATE_GRN":
      target.status = "GRN_CREATED";
      push(`GRN created (${ev.grnNo})`, ev.by);
      break;

    case "POST_INVENTORY":
      target.status = "INVENTORY_POSTED";
      push(`Inventory posted to ${ev.warehouse}`, ev.by);
      break;

    case "FINANCE_PAY":
      target.status = "PAID";
      push(
        `Paid ${ev.amount ? `ETB ${ev.amount} ` : ""}via ${ev.method ?? "Bank"}`,
        ev.by
      );
      break;
  }

  // Example: fire a small notification on pay/qa
  if (target.status === "PAID") {
    clone.notifications.push({
      id: uid("NTF"),
      at: now(),
      text: `Payment completed for ${prId}`,
      to: ["ProcurementOfficer", "FinanceBudget", "FinancePayment", "PlantManager"],
    });
  }

  return clone;
}

/* ---------------------- Permission guard for buttons --------------------- */

const ALLOW: Partial<Record<PREvent["type"], Role[]>> = {
  PLANT_APPROVE_PR: ["PlantManager"],
  PROCURE_ESTIMATE: ["ProcurementOfficer"],
  DCEO_APPROVE: ["DeputyCEO"],
  CEO_APPROVE: ["CEO"],
  FINANCE_BUDGET_CHECK: ["FinanceBudget", "FinancePayment"],
  FINANCE_FINAL_APPROVE: ["FinancePayment"],
  FIELD_PURCHASE: ["FieldProcurement"],
  QA_RESULT: ["QualityAssurance"],
  CREATE_GRN: ["InventoryManager"],
  POST_INVENTORY: ["InventoryManager"],
  FINANCE_PAY: ["FinancePayment"],
};

export function canTransition(role: Role, ev: PREvent): boolean {
  const allow = ALLOW[ev.type];
  return allow ? allow.includes(role) : true;
}

/* Convenience re-exports used in pages */
export const can = canTransition;
