import type { MarketSnapshot } from "@/domain/trading";

export type MarketConnectionState = "CONNECTING" | "LIVE" | "POLLING" | "DEGRADED" | "OFFLINE";

export type NormalizedMarketState = {
  provider: string;
  connection: MarketConnectionState;
  updatedAt: number;
  contextObservedAt: number | null;
  markets: Record<string, MarketSnapshot>;
  /** Symbols the provider responded for successfully but does not list/support. */
  unavailableSymbols: string[];
};

export type MarketDataListener = (state: NormalizedMarketState) => void;

export interface MarketDataProvider {
  readonly id: string;
  connect(symbols: string[], listener: MarketDataListener): () => void;
  getSnapshot(symbols: string[]): Promise<MarketSnapshot[]>;
}
