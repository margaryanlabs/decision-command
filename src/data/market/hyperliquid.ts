import type { MarketSnapshot } from "@/domain/trading";
import { marketSnapshots } from "@/lib/mock-moneyset";
import type { MarketDataListener, MarketDataProvider, NormalizedMarketState } from "./types";

const INFO_URL = "https://api.hyperliquid.xyz/info";
const WS_URL = "wss://api.hyperliquid.xyz/ws";

type PerpMeta = { universe: Array<{ name: string }> };
type PerpCtx = {
  dayNtlVlm: string;
  funding: string;
  markPx: string;
  midPx?: string | null;
  openInterest: string;
  prevDayPx: string;
};

function demoBySymbol() {
  return Object.fromEntries(marketSnapshots.map((market) => [market.symbol, market]));
}

function finite(value: unknown, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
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
        body: JSON.stringify({ type: "metaAndAssetCtxs" }),
      });
      if (!response.ok) throw new Error(`Hyperliquid info ${response.status}`);
      const payload = (await response.json()) as [PerpMeta, PerpCtx[]];
      const [meta, contexts] = payload;
      const indexBySymbol = new Map(meta.universe.map((asset, index) => [asset.name, index]));

      return symbols.map((symbol) => {
        const base = fallback[symbol];
        const index = indexBySymbol.get(symbol);
        const ctx = index === undefined ? undefined : contexts[index];
        if (!base || !ctx) return base;

        const price = finite(ctx.midPx ?? ctx.markPx, base.price);
        const previous = finite(ctx.prevDayPx, price);
        const change24h = previous > 0 ? ((price - previous) / previous) * 100 : base.change24h;
        const openInterestUnits = finite(ctx.openInterest, 0);

        return {
          ...base,
          price,
          change24h,
          volume24h: finite(ctx.dayNtlVlm, base.volume24h),
          openInterest: openInterestUnits * price,
          fundingRate: finite(ctx.funding, base.fundingRate),
        };
      }).filter(Boolean) as MarketSnapshot[];
    } catch {
      return symbols
        .map((symbol) => fallback[symbol])
        .filter((market): market is MarketSnapshot => Boolean(market));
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
    let contextTimer: ReturnType<typeof setInterval> | null = null;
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

    const refreshContext = async () => {
      const markets = await this.getSnapshot(symbols);
      if (stopped) return;
      const nextMarkets = { ...state.markets };
      for (const market of markets) {
        const current = nextMarkets[market.symbol];
        nextMarkets[market.symbol] = current ? { ...market, price: current.price } : market;
      }
      emit({ markets: nextMarkets });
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
            const price = Number(message.data.mids[symbol]);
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
    void refreshContext();
    contextTimer = setInterval(() => void refreshContext(), 30_000);
    open();

    return () => {
      stopped = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (contextTimer) clearInterval(contextTimer);
      socket?.close();
    };
  }
}

export const hyperliquidMarketProvider = new HyperliquidMarketProvider();
