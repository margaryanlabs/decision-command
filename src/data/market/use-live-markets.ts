import { marketEvidenceFresh } from "@/domain/evidence-freshness";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";
import { useEffect, useMemo, useState } from "react";
import type { MarketSnapshot } from "@/domain/trading";
import { hyperliquidMarketProvider } from "./hyperliquid";
import type { MarketConnectionState, NormalizedMarketState } from "./types";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";

const DEFAULT_SYMBOLS = [...PRODUCTION_DECISION_SYMBOLS];
const MARKET_CACHE_KEY = "veto:last-valid-market-snapshot:v1";

export type MarketDisplayState = "LOADING" | "LIVE" | "STALE" | "UNAVAILABLE" | "ERROR";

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
      unavailableSymbols: [],
    };
  } catch {
    return null;
  }
}

function writeCachedMarkets(state: NormalizedMarketState) {
  if (typeof sessionStorage === "undefined" || (state.connection !== "LIVE" && state.connection !== "POLLING")) return;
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

export function marketDisplayStateFor({
  trusted,
  hasObservedMarket,
  providerUnavailable,
  connection,
}: {
  trusted: boolean;
  hasObservedMarket: boolean;
  providerUnavailable: boolean;
  connection: MarketConnectionState;
}): MarketDisplayState {
  if (trusted) return "LIVE";
  // Preserve the last real observation during a reconnect/outage. It remains
  // explicitly STALE and never becomes fresh decision evidence.
  if (hasObservedMarket) return "STALE";
  if (providerUnavailable) return "UNAVAILABLE";
  if (connection === "CONNECTING") return "LOADING";
  if (connection === "DEGRADED" || connection === "OFFLINE") return "ERROR";
  return "UNAVAILABLE";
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
    unavailableSymbols: [],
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
  const connection = (state.connection === "LIVE" && markets.length > 0 && !isLive ? "DEGRADED" : state.connection) as MarketConnectionState;
  const unavailable = new Set(state.unavailableSymbols.map((symbol) => symbol.toUpperCase()));
  const statusBySymbol: Record<string, MarketDisplayState> = Object.fromEntries(
    requestedSymbols.map((symbol) => [
      symbol,
      marketDisplayStateFor({
        trusted: trustedBySymbol[symbol] === true,
        hasObservedMarket: Boolean(state.markets[symbol]),
        providerUnavailable: unavailable.has(symbol.toUpperCase()),
        connection,
      }),
    ]),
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
    unavailableSymbols: state.unavailableSymbols,
  };
}
