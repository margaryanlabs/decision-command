import type { MarketSnapshot } from "@/domain/trading";
import type { MarketDataListener, MarketDataProvider, NormalizedMarketState } from "./types";

const INFO_URL = "https://api.hyperliquid.xyz/info";
const WS_URL = "wss://api.hyperliquid.xyz/ws";
/** Browser connection failures must not cause ten-second waves of blocked
 * cross-origin requests. Retry the original exchange route periodically. */
let directBrowserRetryAfter = 0;

function validateRelayedMarkets(input: unknown, requested: string[]): MarketSnapshot[] {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("RELAY_INVALID_PAYLOAD");
  const body = input as Record<string, unknown>;
  if (body.ok !== true || body.provider !== "HYPERLIQUID" || !Array.isArray(body.markets)) {
    throw new Error("RELAY_INVALID_SOURCE");
  }
  const wanted = new Set(requested);
  return body.markets.map((value: unknown) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("RELAY_INVALID_MARKET");
    const row = value as MarketSnapshot;
    if (!wanted.has(row.symbol) || !Number.isFinite(row.price) || row.price <= 0 ||
      row.provenance?.source !== "HYPERLIQUID" ||
      !Number.isFinite(row.provenance.observedAt) ||
      !Number.isFinite(row.provenance.priceObservedAt) ||
      row.provenance.observedAt > Date.now() + 1000 ||
      Date.now() - row.provenance.observedAt > 15_000) {
      throw new Error("RELAY_UNTRUSTED_OBSERVATION");
    }
    return row;
  });
}


type PerpMeta = { universe: Array<{ name: string }> };
type PerpCtx = {
  dayNtlVlm: string;
  funding: string;
  markPx: string;
  midPx?: string | null;
  openInterest: string;
  prevDayPx: string;
};

function emptyMarket(symbol: string): MarketSnapshot {
  return {
    symbol,
    price: 0,
    change24h: 0,
    volume24h: 0,
    openInterest: 0,
    fundingRate: 0,
    volatilityScore: 0,
    liquidityScore: 0,
    momentumScore: 0,
    smartMoneyScore: 0,
    opportunityScore: 0,
  };
}

function requiredFinite(value: unknown, field: string) {
  if (value == null || value === "" || typeof value === "boolean") throw new Error(`Hyperliquid ${field} is missing`);
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error(`Hyperliquid ${field} is not finite`);
  return parsed;
}

function clamp(value: number, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value));
}

function mergeMid(base: MarketSnapshot, price: number): MarketSnapshot {
  return { ...base, price, ...(base.provenance ? { provenance: { ...base.provenance, priceObservedAt: Date.now() } } : {}) };
}

export class HyperliquidMarketProvider implements MarketDataProvider {
  readonly id = "hyperliquid";

  async getSnapshot(symbols: string[]): Promise<MarketSnapshot[]> {
    let payload: [PerpMeta, PerpCtx[]];
    try {
      if (typeof window !== "undefined" && Date.now() < directBrowserRetryAfter) {
        throw new Error("DIRECT_BROWSER_COOLDOWN");
      }
      const response = await fetch(INFO_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "metaAndAssetCtxs" }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error(`Hyperliquid info ${response.status}`);
      payload = (await response.json()) as [PerpMeta, PerpCtx[]];
      directBrowserRetryAfter = 0;
    } catch (directError) {
      // Server never calls itself: it reads Hyperliquid directly, so an
      // unavailable exchange cannot trigger recursive fallback requests.
      if (typeof window === "undefined") throw directError;
      directBrowserRetryAfter = Date.now() + 120_000;
      const url = "/api/market-quotes?symbols=" + encodeURIComponent(symbols.join(","));
      const response = await fetch(url, {
        cache: "no-store",
        signal: AbortSignal.timeout(9_000),
      });
      if (!response.ok) throw new Error("HYPERLIQUID_DIRECT_AND_RELAY_UNAVAILABLE");
      return validateRelayedMarkets(await response.json(), symbols);
    }
    const [meta, contexts] = payload;
    const indexBySymbol = new Map(meta.universe.map((asset, index) => [asset.name, index]));
    const observedAt = Date.now();

    // An unsupported/delisted symbol is an asset-availability fact, not a
    // provider transport outage. Return the supported subset and let connect()
    // publish the missing symbols explicitly as UNAVAILABLE.
    return symbols.flatMap((symbol) => {
      const base = emptyMarket(symbol);
      const index = indexBySymbol.get(symbol);
      const ctx = index === undefined ? undefined : contexts[index];
      if (!ctx) return [];

      const price = requiredFinite(ctx.midPx ?? ctx.markPx, `${symbol} price`);
      const previous = requiredFinite(ctx.prevDayPx, `${symbol} previous price`);
      const volume24h = requiredFinite(ctx.dayNtlVlm, `${symbol} day volume`);
      const openInterestUnits = requiredFinite(ctx.openInterest, `${symbol} open interest`);
      const fundingRate = requiredFinite(ctx.funding, `${symbol} funding`);
      if (price <= 0 || previous <= 0 || volume24h < 0 || openInterestUnits < 0) {
        throw new Error(`Hyperliquid context outside sane boundaries for ${symbol}`);
      }

      const change24h = ((price - previous) / previous) * 100;
      const volatilityScore = Math.round(clamp(24 + Math.abs(change24h) * 9));
      const liquidityScore = Math.round(
        clamp(28 + Math.log10(Math.max(1, volume24h) / 1_000_000) * 15, 15, 96),
      );
      const momentumScore = Math.round(clamp(50 + change24h * 5.5));
      const crowdingPenalty = clamp(Math.abs(fundingRate) * 140_000, 0, 35);
      const smartMoneyScore = Math.round(
        clamp(50 + Math.sign(change24h) * Math.min(20, Math.abs(change24h) * 2) - crowdingPenalty),
      );
      const opportunityScore = Math.round(
        clamp(
          liquidityScore * 0.42 +
            (100 - volatilityScore) * 0.28 +
            (100 - crowdingPenalty * 2) * 0.18 +
            Math.abs(momentumScore - 50) * 0.24,
        ),
      );

      return [{
        ...base,
        price,
        change24h,
        volume24h,
        openInterest: openInterestUnits * price,
        fundingRate,
        volatilityScore,
        liquidityScore,
        momentumScore,
        smartMoneyScore,
        opportunityScore,
        provenance: {
          source: "HYPERLIQUID",
          observed: ["price", "change24h", "volume24h", "openInterest", "fundingRate"],
          derived: [
            "volatilityScore",
            "liquidityScore",
            "momentumScore",
            "smartMoneyScore",
            "opportunityScore",
          ],
          observedAt,
          priceObservedAt: observedAt,
        },
      }];
    });
  }

  connect(symbols: string[], listener: MarketDataListener): () => void {
    if (typeof window === "undefined") {
      return () => undefined;
    }

    let stopped = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let contextTimer: ReturnType<typeof setInterval> | null = null;
    let attempts = 0;
    let contextHealthy = false;
    let contextRefreshing = false;
    let streamObserved = false;
    let streamObservedAt = 0;
    let supportedSymbols = new Set<string>();
    let state: NormalizedMarketState = {
      provider: this.id,
      connection: "CONNECTING",
      updatedAt: Date.now(),
      contextObservedAt: null,
      markets: {},
      unavailableSymbols: [],
    };

    const emit = (next: Partial<NormalizedMarketState>) => {
      state = { ...state, ...next, updatedAt: Date.now() };
      listener(state);
    };

    const refreshContext = async () => {
      if (contextRefreshing || stopped) return;
      contextRefreshing = true;
      try {
        const markets = await this.getSnapshot(symbols);
        if (stopped) return;
        const contextObservedAt = Date.now();
        supportedSymbols = new Set(markets.map((market) => market.symbol));
        const unavailableSymbols = symbols.filter((symbol) => !supportedSymbols.has(symbol));
        const nextMarkets = Object.fromEntries(
          markets.map((market) => {
            const current = state.markets[market.symbol];
            const keepStreamedPrice = streamObserved && Date.now() - streamObservedAt < 15_000
              && current?.provenance?.source === "HYPERLIQUID"
              && Date.now() - (current.provenance.priceObservedAt ?? 0) < 15_000;
            return [market.symbol, { ...market,
              price: keepStreamedPrice ? current.price : market.price,
              provenance: { ...market.provenance!, priceObservedAt: keepStreamedPrice
                ? current.provenance?.priceObservedAt ?? contextObservedAt : contextObservedAt },
            }];
          }),
        );
        contextHealthy = true;
        emit({
          provider: this.id,
          markets: nextMarkets,
          unavailableSymbols,
          contextObservedAt,
          // A fresh REST snapshot is a valid read-only market observation even
          // when WebSocket is blocked. Never label the stream as LIVE in this case.
          connection: streamObserved && Date.now() - streamObservedAt < 15_000 ? "LIVE" : "POLLING",
        });
      } catch {
        if (stopped) return;
        contextHealthy = false;
        emit({
          provider: this.id,
          connection: "DEGRADED",
        });
      } finally {
        contextRefreshing = false;
      }
    };

    const open = () => {
      if (stopped) return;
      streamObserved = false;
      streamObservedAt = 0;
      emit({ connection: contextHealthy ? "POLLING" : attempts === 0 ? "CONNECTING" : "DEGRADED" });
      try {
        socket = new WebSocket(WS_URL);
      } catch {
        // Browser or network policy may forbid WebSocket construction.
        // Keep independent public REST observations available without lying
        // that a streaming connection was ever established.
        attempts += 1;
        emit({ connection: contextHealthy ? "POLLING" : "DEGRADED" });
        reconnectTimer = setTimeout(open, Math.min(20_000, 1_000 * 2 ** Math.min(attempts, 4)));
        return;
      }

      socket.onopen = () => {
        attempts = 0;
        emit({ connection: contextHealthy ? "POLLING" : "CONNECTING" });
        socket?.send(JSON.stringify({ method: "subscribe", subscription: { type: "allMids" } }));
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data) as {
            channel?: string;
            data?: { mids?: Record<string, string> };
          };
          if (message.channel !== "allMids" || !message.data?.mids) return;
          // If none of the requested symbols are supported, the provider can still
          // be healthy; that is UNAVAILABLE for the assets, not ERROR for transport.
          streamObserved = supportedSymbols.size > 0 && [...supportedSymbols].some((symbol) =>
            Number.isFinite(Number(message.data?.mids?.[symbol])) && Number(message.data?.mids?.[symbol]) > 0,
          );
          if (!contextHealthy || !streamObserved) {
            emit({ connection: contextHealthy ? "POLLING" : "DEGRADED" });
            return;
          }
          streamObservedAt = Date.now();
          const nextMarkets = { ...state.markets };
          for (const symbol of supportedSymbols) {
            const price = Number(message.data.mids[symbol]);
            const base = nextMarkets[symbol];
            if (base?.provenance?.source === "HYPERLIQUID" && Number.isFinite(price) && price > 0) {
              nextMarkets[symbol] = mergeMid(base, price);
            }
          }
          emit({ provider: this.id, markets: nextMarkets, connection: "LIVE" });
        } catch {
          streamObserved = false;
          streamObservedAt = 0;
          emit({ connection: contextHealthy ? "POLLING" : "DEGRADED" });
        }
      };

      socket.onerror = () => {
        streamObserved = false;
        streamObservedAt = 0;
        emit({ connection: contextHealthy ? "POLLING" : "DEGRADED" });
      };
      socket.onclose = () => {
        if (stopped) return;
        streamObserved = false;
        streamObservedAt = 0;
        attempts += 1;
        emit({ connection: contextHealthy ? "POLLING" : attempts > 4 ? "OFFLINE" : "DEGRADED" });
        const wait = Math.min(20_000, 1_000 * 2 ** Math.min(attempts, 4));
        reconnectTimer = setTimeout(open, wait);
      };
    };

    listener(state);
    void refreshContext();
    // Polling fallback refreshes before the 15s quote-trust window expires.
    // One public, non-authenticated REST request per 10s for the entire symbol set.
    contextTimer = setInterval(() => void refreshContext(), 10_000);
    if (typeof WebSocket !== "undefined") open();

    return () => {
      stopped = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (contextTimer) clearInterval(contextTimer);
      socket?.close();
    };
  }
}

export const hyperliquidMarketProvider = new HyperliquidMarketProvider();
