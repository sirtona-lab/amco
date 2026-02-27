import { API_BASE } from "./config";
import { authFetch } from "./http";

export type BudgetEntry = {
  id: string;
  label: string;
  value: number;
};

export type BudgetSection = {
  id: string;
  title: string;
  kind: "income" | "expense";
  entries: BudgetEntry[];
};

export type BudgetSummary = {
  revenue: number;
  expense: number;
  profitBeforeTax: number;
  profitTax: number;
  netProfit: number;
  contingency: number;
};

export type BudgetRequest = {
  id: string;
  fromId: string;
  toId: string;
  amount: number;
  reason: string;
  raisedBy: string;
  status: "Pending" | "Approved" | "Rejected";
  history: { at: string; by: string; action: string }[];
};

async function fetchJson<T>(path: string): Promise<T> {
  const res = await authFetch(`${API_BASE}${path}`);
  if (!res.ok) {
    throw new Error(await res.text());
  }
  return (await res.json()) as T;
}

export const fetchBudgetSections = () => fetchJson<BudgetSection[]>("/budget/sections");
export const fetchBudgetSummary = () => fetchJson<BudgetSummary>("/budget/summary");
export const fetchBudgetRequests = () => fetchJson<BudgetRequest[]>("/budget/requests");
