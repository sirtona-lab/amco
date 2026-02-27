import { create, type StateCreator } from "zustand";
import { uid, now } from "./utils";
import type { MaterialRequest, WorkflowState } from "./types";

/** ---- Initial state ------------------------------------------------------ */
const initial: WorkflowState = {
  mrs: {},
  prs: {},
  qas: {},
  grns: {},
  inv: {},
  pays: {},
  notifications: [],
};

/** ---- Actions (public API) ----------------------------------------------- */
type Actions = {
  /** seed a demo Material Request */
  seedMR: (partial?: Partial<MaterialRequest>) => string;

  /** shallow-merge loader */
  load: (s: Partial<WorkflowState>) => void;

  /**
   * Strongly typed updater for workflow reducers.
   * Usage: s.update(st => applyMR(st, id, ev))
   */
  update: (fn: (s: WorkflowState) => WorkflowState) => void;
};

/** Store type */
export type WorkflowStore = WorkflowState & Actions;

/** ---- State creator with full typing on `state` in set callbacks ---------- */
const creator: StateCreator<WorkflowStore> = (set, _get) => ({
  ...initial,

  seedMR: (partial) => {
    const id = uid("MR");
    const mr: MaterialRequest = {
      id,
      site: partial?.site ?? "Project A",
      requester: partial?.requester ?? "site.eng@amco.com",
      createdAt: now(),
      items:
        partial?.items ??
        [
          { name: "Plywood 18mm", qty: 50, unit: "pcs" },
        ],
      status: "MR_SUBMITTED",
      history: [{ at: now(), by: "SiteEngineer", action: "MR Submitted (seed)" }],
    };

    // NOTE: state is strongly typed as WorkflowStore here
    set((state) => ({
      ...state,
      mrs: { ...state.mrs, [id]: mr },
    }));

    return id;
  },

  load: (s) =>
    set((state) => ({
      ...state,
      ...s,
    })),

  update: (fn) =>
    set((state) => fn(state)), // `state` is WorkflowStore (compatible with WorkflowState)
});

/** ---- Hook ---------------------------------------------------------------- */
export const useWorkflow = create<WorkflowStore>()(creator);
