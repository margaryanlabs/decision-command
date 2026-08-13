import { useEffect, useMemo, useState } from "react";
import type { MarketSnapshot } from "@/domain/trading";
import { marketSnapshots } from "@/lib/mock-moneyset";
import { hyperliquidMarketProvider } from "./hyperliquid";
import type { MarketConnectionState, NormalizedMarketState } from "./types";

const DEFAULT_SYMBOLS = ["BTC", "ETH", "SOL", "HYPE", "AAVE"];

const initialMarkets = Object.fromEntries(marketSnapshots.map((market) => [market.symbol, market]));

export function useLiveMarkets(symbols: string[] = DEFAULT_SYMBOLS) {
  const stableSymbols = useMemo(() => symbols.join(","), [symbols]);
  const [state, setState] = useState<NormalizedMarketState>({
    provider: "demo",
    connection: "CONNECTING",
    updatedAt: Date.now(),
    contextObservedAt: null,
    markets: initialMarkets,
  });

  useEffect(() => {
    return hyperliquidMarketProvider.connect(stableSymbols.split(","), setState);
  }, [stableSymbols]);

  const markets = stableSymbols
    .split(",")
    .map((symbol) => state.markets[symbol] ?? initialMarkets[symbol])
    .filter((market): market is MarketSnapshot => Boolean(market));

  return {
    markets,
    bySymbol: state.markets,
    provider: state.provider,
    connection: state.connection as MarketConnectionState,
    updatedAt: state.updatedAt,
    contextObservedAt: state.contextObservedAt,
    isLive: state.connection === "LIVE" && state.provider === "hyperliquid",
  };
}
