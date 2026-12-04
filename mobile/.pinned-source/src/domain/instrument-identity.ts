export const PRODUCTION_DECISION_SYMBOLS = [
  "BTC",
  "ETH",
  "SOL",
  "BNB",
  "XRP",
  "DOGE",
  "AVAX",
  "LINK",
  "SUI",
  "AAVE",
] as const;

export type ProductionDecisionSymbol = (typeof PRODUCTION_DECISION_SYMBOLS)[number];

const CANONICAL_INSTRUMENTS: Record<ProductionDecisionSymbol, string> = {
  BTC: "BTC-USDT:perpetual",
  ETH: "ETH-USDT:perpetual",
  SOL: "SOL-USDT:perpetual",
  BNB: "BNB-USDT:perpetual",
  XRP: "XRP-USDT:perpetual",
  DOGE: "DOGE-USDT:perpetual",
  AVAX: "AVAX-USDT:perpetual",
  LINK: "LINK-USDT:perpetual",
  SUI: "SUI-USDT:perpetual",
  AAVE: "AAVE-USDT:perpetual",
};

export function isProductionDecisionSymbol(value: string): value is ProductionDecisionSymbol {
  return PRODUCTION_DECISION_SYMBOLS.includes(value.toUpperCase() as ProductionDecisionSymbol);
}

export function canonicalInstrumentId(symbol: string): string {
  const upper = symbol.trim().toUpperCase();
  return isProductionDecisionSymbol(upper) ? CANONICAL_INSTRUMENTS[upper] : upper;
}

export function canonicalDisplaySymbol(instrumentId: string): string {
  const upper = instrumentId.trim().toUpperCase();
  const match = Object.entries(CANONICAL_INSTRUMENTS).find(([, canonical]) => canonical.toUpperCase() === upper);
  return match?.[0] ?? upper.replace(/[-_/](USDT|USDC|USD).*$/i, "");
}

/**
 * Public read models use percentage points (0..100). Legacy producers may still emit fractions (0..1).
 * Normalize both without ever allowing impossible values through the UI.
 */
export function confidencePoints(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  if (value <= 1) return value * 100;
  if (value <= 100) return value;
  return null;
}
