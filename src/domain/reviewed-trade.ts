import type { TradeSide } from "@/domain/trading";

export type ReviewedTradeVerdict = "PASS" | "REVIEW" | "BLOCK";

export type ReviewedTradeContext = {
  version: 1;
  reviewedAt: number;
  symbol: string;
  side: TradeSide;
  entry: number;
  stop: number;
  target: number;
  sizeUsd: number;
  leverage: number;
  verdict: ReviewedTradeVerdict;
  decisionScore: number;
  riskPct: number;
  riskReward: number;
  projectedRiskScore: number;
  playbookId: string | null;
  playbookVerdict: ReviewedTradeVerdict | null;
  reasons: string[];
};

const KEY = "veto:reviewed-trade:v1";
const MAX_AGE_MS = 30 * 60 * 1000;

export function saveReviewedTrade(context: ReviewedTradeContext) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, JSON.stringify(context));
}

export function loadReviewedTrade(symbol?: string): ReviewedTradeContext | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as ReviewedTradeContext;
    if (value.version !== 1 || !value.reviewedAt || Date.now() - value.reviewedAt > MAX_AGE_MS) {
      window.localStorage.removeItem(KEY);
      return null;
    }
    if (symbol && value.symbol !== symbol) return null;
    return value;
  } catch {
    return null;
  }
}

export function clearReviewedTrade() {
  if (typeof window !== "undefined") window.localStorage.removeItem(KEY);
}
