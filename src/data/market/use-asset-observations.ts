import { ASSET_CATALOG, type AssetDefinition } from "@/domain/asset-catalog";
import { useCrossAssetContext, type CrossAssetContextState } from "@/data/intelligence/use-cross-asset-context";
import { useLiveMarkets, type MarketDisplayState } from "./use-live-markets";

export type AssetObservationState = "LOADING" | "LIVE" | "STALE" | "UNAVAILABLE" | "ERROR";

export type AssetObservation = {
  state: AssetObservationState;
  value: number | null;
  change24h: number | null;
  unit: string | null;
  observedAt: string | number | null;
  provider: string | null;
  seriesId: string | null;
  kind: "market" | "context" | "none";
};

export const CONTEXT_CRYPTO_SYMBOLS = ASSET_CATALOG.filter(
  (asset) => asset.assetClass === "crypto" && asset.coverage !== "LIVE_DECISION",
).map((asset) => asset.symbol);

function marketState(
  state: MarketDisplayState | undefined,
  connection: string,
): AssetObservationState {
  if (state === "LIVE" || state === "STALE" || state === "LOADING" || state === "UNAVAILABLE" || state === "ERROR") return state;
  if (connection === "DEGRADED" || connection === "OFFLINE") return "ERROR";
  if (connection === "CONNECTING") return "LOADING";
  return "UNAVAILABLE";
}

function crossState(state: CrossAssetContextState): AssetObservationState {
  return state;
}

export function useAssetObservations(cryptoSymbols: string[] = CONTEXT_CRYPTO_SYMBOLS) {
  const crypto = useLiveMarkets(cryptoSymbols);
  const crossAsset = useCrossAssetContext();

  const forAsset = (asset: AssetDefinition): AssetObservation => {
    if (asset.assetClass === "crypto" && asset.coverage !== "LIVE_DECISION") {
      const row = crypto.bySymbol[asset.symbol];
      const state = marketState(crypto.statusBySymbol[asset.symbol], crypto.connection);
      const price = Number(row?.price);
      return {
        state,
        value: Number.isFinite(price) && price > 0 ? price : null,
        change24h: typeof row?.change24h === "number" && Number.isFinite(row.change24h) ? row.change24h : null,
        unit: "usd",
        observedAt: row?.provenance?.priceObservedAt ?? null,
        provider: row ? crypto.provider : null,
        seriesId: null,
        kind: row ? "market" : "none",
      };
    }

    const row = crossAsset.bySymbol[asset.symbol];
    const state = crossState(crossAsset.stateFor(asset.symbol));
    const value = Number(row?.value);
    return {
      state,
      value: Number.isFinite(value) ? value : null,
      change24h: null,
      unit: row?.unit ?? null,
      observedAt: row?.observed_at ?? null,
      provider: row?.provider ?? null,
      seriesId: row?.series_id ?? null,
      kind: row ? "context" : "none",
    };
  };

  return {
    forAsset,
    crypto,
    crossAsset,
  };
}
