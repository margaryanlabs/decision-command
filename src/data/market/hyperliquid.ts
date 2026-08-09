import type { MarketSnapshot } from "@/domain/trading";
import { marketSnapshots } from "@/lib/mock-moneyset";
import type { MarketDataListener, MarketDataProvider, NormalizedMarketState } from "./types";

const INFO_URL = "https://api.hyperliquid.xyz/info";
const WS_URL = "wss://api.hyperliquid.xyz/ws";

function demoBySymbol() {
  return Object.fromEntries(marketSnapshots.map((market) => [market.symbol, market]));
}

function mergeMid(base: MarketSnapshot, price: number): MarketSnapshot {
  return { ...base, price };
}

export class HyperliquidMarketProvider implements MarketDataProvider {
  readonly id = "hyperliquid";

  async getSnapshot(symbols: string[]): Promise<MarketSnapshot[]> {
    const fallback = demoBySymbol();
    try {
      const response = await fetch(INFO_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "allMids" }),
      });
      if (!response.ok) throw new Error(`Hyperliquid info ${response.status}`);
      const mids = (await response.json()) as Record<string, string>;
      return symbols.map((symbol) => {
        const base = fallback[symbol];
        const parsed = Number(mids[symbol]);
        return base && Number.isFinite(parsed) ? mergeMid(base, parsed) : base;
      }).filter(Boolean) as MarketSnapshot[];
    } catch {
      return symbols.map((symbol) => fallback[symbol]).filter(Boolean);
    }
  }

  connect(symbols: string[], listener: MarketDataListener): () => void {
    if (typeof window === "undefined" || typeof WebSocket === "undefined") {
      return () => undefined;
    }

    const fallback = demoBySymbol();
    let stopped = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;
    let state: NormalizedMarketState = {
      provider: this.id,
      connection: "CONNECTING",
      updatedAt: Date.now(),
      markets: Object.fromEntries(symbols.map((symbol) => [symbol, fallback[symbol]]).filter(([, value]) => Boolean(value))),
    };

    const emit = (next: Partial<NormalizedMarketState>) => {
      state = { ...state, ...next, updatedAt: Date.now() };
      listener(state);
    };

    const open = () => {
      if (stopped) return;
      emit({ connection: attempts === 0 ? "CONNECTING" : "DEGRADED" });
      socket = new WebSocket(WS_URL);

      socket.onopen = () => {
        attempts = 0;
        emit({ connection: "LIVE" });
        socket?.send(JSON.stringify({ method: "subscribe", subscription: { type: "allMids" } }));
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data) as { channel?: string; data?: { mids?: Record<string, string> } };
          if (message.channel !== "allMids" || !message.data?.mids) return;
          const nextMarkets = { ...state.markets };
          for (const symbol of symbols) {
            const raw = message.data.mids[symbol];
            const price = Number(raw);
            const base = nextMarkets[symbol] ?? fallback[symbol];
            if (base && Number.isFinite(price)) nextMarkets[symbol] = mergeMid(base, price);
          }
          emit({ markets: nextMarkets, connection: "LIVE" });
        } catch {
          emit({ connection: "DEGRADED" });
        }
      };

      socket.onerror = () => emit({ connection: "DEGRADED" });
      socket.onclose = () => {
        if (stopped) return;
        attempts += 1;
        emit({ connection: attempts > 4 ? "OFFLINE" : "DEGRADED" });
        const wait = Math.min(20_000, 1_000 * 2 ** Math.min(attempts, 4));
        reconnectTimer = setTimeout(open, wait);
      };
    };

    listener(state);
    void this.getSnapshot(symbols).then((markets) => {
      if (stopped) return;
      emit({ markets: Object.fromEntries(markets.map((market) => [market.symbol, market])) });
    });
    open();

    return () => {
      stopped = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socket?.close();
    };
  }
}

export const hyperliquidMarketProvider = new HyperliquidMarketProvider();
