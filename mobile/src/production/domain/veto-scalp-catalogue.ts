import type { HelixInstrument, HelixSegment, HelixVenue } from "./veto-helix-market-universe.ts";
import { vetoVenueFeed, type VetoFlowVenue } from "./veto-multivenue-flow.ts";

export const SCALP_VENUES = [
  ["binance-spot", "Binance Spot"], ["binance-usdm", "Binance USD-M Perpetual"],
  ["bybit-spot", "Bybit Spot"], ["bybit-linear", "Bybit Linear Perpetual"],
  ["okx-spot", "OKX Spot"], ["okx-swap", "OKX SWAP"],
  ["kraken-spot", "Kraken Spot"], ["hyperliquid", "Hyperliquid Perpetual"],
] as const satisfies readonly (readonly [VetoFlowVenue, string])[];

export const SCALP_BASE_SYMBOL = /^[A-Z0-9]{1,20}$/;
export const SCALP_BOOTSTRAP_SYMBOLS: readonly string[] = ["BTC", "ETH", "SOL"];

export const SCALP_CEX_SEGMENT = {
  "binance-spot": ["binance", "spot", "SPOT"],
  "binance-usdm": ["binance", "usd_m", "PERPETUAL"],
  "bybit-spot": ["bybit", "spot", "SPOT"],
  "bybit-linear": ["bybit", "usd_m", "LinearPerpetual"],
  "okx-spot": ["okx", "spot", "SPOT"],
  "okx-swap": ["okx", "usd_m", "LINEAR_SWAP"],
} as const satisfies Partial<Record<VetoFlowVenue, readonly [HelixVenue, HelixSegment, string]>>;

export function scalpVenue(input: unknown): VetoFlowVenue | null {
  return SCALP_VENUES.find(([venue]) => venue === input)?.[0] ?? null;
}

export function scalpCatalogueSymbols(raw: readonly unknown[]): string[] {
  return [...new Set(raw.filter((symbol): symbol is string =>
    typeof symbol === "string" && SCALP_BASE_SYMBOL.test(symbol)))].sort();
}

export function scalpCexSymbols(
  venue: keyof typeof SCALP_CEX_SEGMENT,
  rows: readonly HelixInstrument[],
): string[] {
  const [exchange, segment, contractType] = SCALP_CEX_SEGMENT[venue];
  return scalpCatalogueSymbols(rows.flatMap(row => {
    const feed = vetoVenueFeed(venue, row.base);
    if (!feed || row.venue !== exchange || row.segment !== segment || row.contractType !== contractType ||
      row.symbol !== feed.exchangeSymbol || row.quote !== feed.quote ||
      (segment !== "spot" && row.settlement !== "USDT")) return [];
    return [row.base];
  }));
}

export function scalpHyperliquidSymbols(raw: unknown): string[] {
  if (!raw || typeof raw !== "object" || !("universe" in raw) || !Array.isArray(raw.universe))
    return [];
  return scalpCatalogueSymbols(raw.universe.flatMap((row: unknown) => {
    if (!row || typeof row !== "object" || !("name" in row) ||
      ("isDelisted" in row && row.isDelisted !== false)) return [];
    return [row.name];
  }));
}
