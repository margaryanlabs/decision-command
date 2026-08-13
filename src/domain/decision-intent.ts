import type { TradeSide } from "@/domain/trading";

export type DecisionIntent = {
  version: 1;
  createdAt: number;
  symbol: string;
  side: TradeSide;
  sizeUsd: number;
};

const KEY = "veto:decision-intent:v1";
const MAX_AGE_MS = 30 * 60 * 1000;

export function saveDecisionIntent(intent: Omit<DecisionIntent, "version" | "createdAt">) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(
    KEY,
    JSON.stringify({ ...intent, version: 1, createdAt: Date.now() } satisfies DecisionIntent),
  );
}

export function loadDecisionIntent(symbol?: string): DecisionIntent | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as DecisionIntent;
    if (
      value.version !== 1 ||
      !value.createdAt ||
      Date.now() - value.createdAt > MAX_AGE_MS ||
      !Number.isFinite(value.sizeUsd) ||
      value.sizeUsd <= 0
    ) {
      window.localStorage.removeItem(KEY);
      return null;
    }
    if (symbol && value.symbol !== symbol) return null;
    return value;
  } catch {
    return null;
  }
}

export function clearDecisionIntent() {
  if (typeof window !== "undefined") window.localStorage.removeItem(KEY);
}
