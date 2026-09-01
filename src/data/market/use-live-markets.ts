import { marketEvidenceFresh } from "@/domain/evidence-freshness";
import { useEffect, useMemo, useState } from "react";
import type { MarketSnapshot } from "@/domain/trading";
import { hyperliquidMarketProvider } from "./hyperliquid";
import type { MarketConnectionState, NormalizedMarketState } from "./types";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";

const DEFAULT_SYMBOLS = ["BTC", "ETH", "SOL", "HYPE", "AAVE"];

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
    return hyperliquidMarketProvider.connect(stableSymbols.split(","), setState);
  }, [stableSymbols]);

  const markets = stableSymbols
    .split(",")
    .map((symbol) => state.markets[symbol])
    .filter((market): market is MarketSnapshot => Boolean(market));

  const trustedBySymbol = Object.fromEntries(markets.map((market) => [market.symbol, marketEvidenceFresh(market, state.connection, now)]));
  const isLive = state.provider === "hyperliquid" && Object.values(trustedBySymbol).some(Boolean);
  return {
    markets,
    bySymbol: state.markets,
    provider: state.provider,
    connection: (state.connection === "LIVE" && !isLive ? "DEGRADED" : state.connection) as MarketConnectionState,
    updatedAt: state.updatedAt,
    contextObservedAt: state.contextObservedAt,
    isLive,
    trustedBySymbol,
  };
}
