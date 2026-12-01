import type { VenueId } from "@/domain/execution-infra";

export type PaperOrder = {
  id: string;
  createdAt: number;
  symbol: string;
  side: "LONG" | "SHORT";
  notionalUsd: number;
  entry: number;
  stop: number;
  target: number;
  leverage: number;
  decisionScore: number;
  portfolioRiskBefore: number;
  portfolioRiskAfter: number;
  ruleVerdict: "PASS" | "REVIEW" | "BLOCK";
  recommendedVenue?: VenueId;
  backupVenue?: VenueId;
  routeScore?: number;
  projectedVenueExposurePct?: number;
};

const KEY = "veto:paper-orders:v1";
export function listPaperOrders(): PaperOrder[] {
  if (typeof window === "undefined") return [];
  try { const rows = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(rows) ? rows : []; } catch { return []; }
}
export function savePaperOrder(order: PaperOrder) {
  if (typeof window === "undefined") return;
  const next = [order, ...listPaperOrders()].slice(0, 200);
  localStorage.setItem(KEY, JSON.stringify(next));
}
