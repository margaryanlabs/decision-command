import { marketEvidenceFresh } from "@/domain/evidence-freshness";
import { useEffect, useMemo, useState } from "react";
import type { MarketSnapshot } from "@/domain/trading";
import { hyperliquidMarketProvider } from "./hyperliquid";
import type { MarketConnectionState, NormalizedMarketState } from "./types";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";

const DEFAULT_SYMBOLS = ["BTC", "ETH", "SOL", "HYPE", "AAVE"];
const MARKET_CACHE_KEY = "veto:last-valid-market-snapshot:v1";

export type MarketDisplayState = "LOADING" | "LIVE" | "STALE" | "UNAVAILABLE";

type CachedMarketState = {
  savedAt: number;
  contextObservedAt: number | null;
  markets: Record<string, MarketSnapshot>;
};

function readCachedMarkets(symbols: string[]): NormalizedMarketState | null {
  if (typeof sessionStorage === "undefined") return null;
  try {
    const parsed = JSON.parse(sessionStorage.getItem(MARKET_CACHE_KEY) ?? "null") as CachedMarketState | null;
    if (!parsed || !parsed.markets || typeof parsed.savedAt !== "number") return null;
    const requested = new Set(symbols.map((symbol) => symbol.toUpperCase()));
    const markets = Object.fromEntries(
      Object.entries(parsed.markets).filter(([symbol, market]) => {
        const price = Number(market?.price);
        return requested.has(symbol.toUpperCase()) && Number.isFinite(price) && price > 0;
      }),
    );
    if (!Object.keys(markets).length) return null;
    return {
      provider: "hyperliquid",
      connection: "CONNECTING",
      updatedAt: parsed.savedAt,
      contextObservedAt: parsed.contextObservedAt ?? null,
      markets,
    };
  } catch {
    return null;
  }
}

function writeCachedMarkets(state: NormalizedMarketState) {
  if (typeof sessionStorage === "undefined" || state.connection !== "LIVE") return;
  const markets = Object.fromEntries(
    Object.entries(state.markets).filter(([, market]) => {
      const price = Number(market?.price);
      return Number.isFinite(price) && price > 0;
    }),
  );
  if (!Object.keys(markets).length) return;
  try {
    const payload: CachedMarketState = {
      savedAt: state.updatedAt,
      contextObservedAt: state.contextObservedAt,
      markets,
    };
    sessionStorage.setItem(MARKET_CACHE_KEY, JSON.stringify(payload));
  } catch {
    /* Browser storage is optional; live evidence remains the authority. */
  }
}

export function useLiveMarkets(symbols: string[] = DEFAULT_SYMBOLS) {
  const now = useEvidenceClock();
  const stableSymbols = useMemo(() => symbols.join(","), [symbols]);
  const [state, setState] = useState<NormalizedMarketState>({
    provider: "hyperliquid",
    connection: "CONNECTING",
    updatedAt: Date.now(),
    contextObservedAt: null,
    markets: {},
  });

  useEffect(() => {
    if (!stableSymbols) return;
    const requested = stableSymbols.split(",");
    const cached = readCachedMarkets(requested);
    if (cached) setState(cached);
    return hyperliquidMarketProvider.connect(requested, (next) => {
      setState(next);
      writeCachedMarkets(next);
    });
  }, [stableSymbols]);

  const requestedSymbols = stableSymbols.split(",").filter(Boolean);
  const markets = requestedSymbols
    .map((symbol) => state.markets[symbol])
    .filter((market): market is MarketSnapshot => Boolean(market));

  const trustedBySymbol = Object.fromEntries(
    markets.map((market) => [market.symbol, marketEvidenceFresh(market, state.connection, now)]),
  );
  const isLive = state.provider === "hyperliquid" && Object.values(trustedBySymbol).some(Boolean);
  const connection = (state.connection === "LIVE" && !isLive ? "DEGRADED" : state.connection) as MarketConnectionState;
  const statusBySymbol: Record<string, MarketDisplayState> = Object.fromEntries(
    requestedSymbols.map((symbol) => {
      const market = state.markets[symbol];
      if (trustedBySymbol[symbol]) return [symbol, "LIVE"];
      if (market) return [symbol, "STALE"];
      if (connection === "CONNECTING") return [symbol, "LOADING"];
      return [symbol, "UNAVAILABLE"];
    }),
  );

  return {
    markets,
    bySymbol: state.markets,
    provider: state.provider,
    connection,
    updatedAt: state.updatedAt,
    contextObservedAt: state.contextObservedAt,
    isLive,
    trustedBySymbol,
    statusBySymbol,
  };
}
