/**
 * VETO Market Data Gateway: deterministic, process-local read model.
 * One source key = one venue + instrument + quote. No blended order books,
 * no cross-venue fallback and no execution or account access.
 */
import type { VetoVenueEvent, VetoVenueFeed } from "./veto-multivenue-flow.ts";
import { CHART_DEPTH_SPACING_MS } from "./chart-order-flow.ts";
import type { VetoLiveBook, VetoLiveTrade } from "./veto-live-market.ts";

export type GatewayFeed = Pick<VetoVenueFeed,
  "venue" | "base" | "symbol" | "exchangeSymbol" | "quote" | "quality">;
export type GatewayStatus = "CONNECTING" | "LIVE" | "DEGRADED";
export type GatewaySnapshot = {
  kind: "VETO_MARKET_GATEWAY_V1";
  venue: GatewayFeed["venue"]; base: GatewayFeed["base"]; symbol: string;
  exchangeSymbol: string; quote: GatewayFeed["quote"]; quality: GatewayFeed["quality"];
  transport: "SERVER_WS"; sourceKey: string; status: GatewayStatus;
  issue: string | null; connected: boolean; revision: number; epoch: number;
  receivedAt: number | null; bookAt: number | null; tradesAt: number | null;
  bookCurrent: boolean; tradesCurrent: boolean;
  book: VetoLiveBook | null; trades: VetoLiveTrade[];
  bookHistory: VetoLiveBook[]; depthFrames: VetoLiveBook[]; flowPrints: VetoLiveTrade[];
  session: { startedAt: number | null; buyQuote: number; sellQuote: number; tradeCount: number };
  exchangeClockOffsetMs: number | null; checkedAt: number; authorizesTrade: false;
};

const BOOK_MAX_AGE_MS = 15_000;
const TRADE_MAX_AGE_MS = 15_000;
const EVENT_MAX_AGE_MS = 45_000;
const MAX_DEPTH_FRAMES = 24;
const MAX_FLOW_PRINTS = 120;
const MAX_SEEN_IDS = 1_000;
const WINDOW_MS = 90_000;
const validAt = (timestamp: number, now: number) =>
  Number.isSafeInteger(timestamp) && timestamp >= now - EVENT_MAX_AGE_MS &&
  timestamp <= now + 5_000;
const validValue = (n: number) => Number.isFinite(n) && n > 0;

/** All state is wiped on reconnect, including session CVD and dedupe IDs. */
export function createMarketDataGatewayBuffer(feed: GatewayFeed) {
  const sourceKey = feed.venue + ":" + feed.base + ":" + feed.quote;
  let epoch = 0, revision = 0, connected = false, connectedAt = 0;
  let issue: string | null = null, receivedAt: number | null = null;
  let book: VetoLiveBook | null = null, bookAt: number | null = null;
  let tradesAt: number | null = null, latest: VetoLiveTrade[] = [];
  let frames: VetoLiveBook[] = [], bookHistory: VetoLiveBook[] = [];
  let prints: VetoLiveTrade[] = [];
  let startedAt: number | null = null, buyQuote = 0, sellQuote = 0, tradeCount = 0;
  let clockOffset: number | null = null;
  const ids = new Set<string>(), idQueue: string[] = [];
  const listeners = new Set<(revision: number) => void>();
  const notify = () => {
    revision++;
    for (const listener of listeners) {
      try { listener(revision); } catch { /* consumer cannot break the worker */ }
    }
  };
  const clearObserved = () => {
    book = null; bookAt = null; tradesAt = null; latest = [];
    frames = []; bookHistory = []; prints = [];
    startedAt = null; buyQuote = 0; sellQuote = 0; tradeCount = 0;
    receivedAt = null; clockOffset = null; ids.clear(); idQueue.length = 0;
  };
  const connect = (now: number) => {
    clearObserved(); connected = true; connectedAt = now; issue = null; epoch++;
    notify();
  };
  const disconnect = (reason: string, _now: number) => {
    clearObserved(); connected = false; issue = reason.slice(0, 64);
    notify();
  };
  const ingest = (event: VetoVenueEvent | null, now: number): boolean => {
    if (!connected) return false;
    if (!event) return true;
    if (event.kind === "gap") {
      disconnect(event.reason, now);
      return false;
    }
    if (event.kind === "book") {
      const candidate = event.book;
      if (event.quality !== feed.quality || candidate.symbol !== feed.symbol ||
        !validAt(candidate.observedAt, now) ||
        candidate.bids.length === 0 || candidate.asks.length === 0 ||
        candidate.bids.length > 50 || candidate.asks.length > 50 ||
        candidate.bids[0]!.price >= candidate.asks[0]!.price ||
        [...candidate.bids, ...candidate.asks].some(level =>
          !validValue(level.price) || !validValue(level.size) ||
          !validValue(level.quoteNotional))) {
        disconnect("INVALID_BOOK", now);
        return false;
      }
      if (bookAt !== null && candidate.observedAt < bookAt) return true;
      book = candidate;
      bookAt = candidate.observedAt;
      bookHistory = [...bookHistory, candidate].slice(-3);
      const previousFrame = frames.at(-1);
      if (!previousFrame || Math.floor(candidate.observedAt / CHART_DEPTH_SPACING_MS) >
        Math.floor(previousFrame.observedAt / CHART_DEPTH_SPACING_MS)) {
        frames = [...frames.filter(frame => frame.observedAt >= now - WINDOW_MS), candidate]
          .slice(-MAX_DEPTH_FRAMES);
      }
      clockOffset = Math.abs(now - candidate.observedAt) <= EVENT_MAX_AGE_MS ?
        now - candidate.observedAt : null;
      receivedAt = now;
      notify();
      return true;
    }
    let added = 0;
    for (const trade of event.trades) {
      if (trade.symbol !== feed.symbol || !trade.id.startsWith(feed.symbol + ":") ||
        !validAt(trade.time, now) || !validValue(trade.price) ||
        !validValue(trade.size) || !validValue(trade.quoteNotional) ||
        (trade.side !== "A" && trade.side !== "B") || ids.has(trade.id)) continue;
      ids.add(trade.id); idQueue.push(trade.id);
      if (idQueue.length > MAX_SEEN_IDS) ids.delete(idQueue.shift()!);
      prints.push(trade);
      latest = [trade, ...latest].sort((a, b) => b.time - a.time ||
        a.id.localeCompare(b.id)).slice(0, 24);
      tradesAt = Math.max(tradesAt ?? 0, trade.time);
      startedAt ??= trade.time;
      if (trade.side === "B") buyQuote += trade.quoteNotional;
      else sellQuote += trade.quoteNotional;
      tradeCount++; added++;
    }
    if (added) {
      prints = prints.filter(t => t.time >= now - WINDOW_MS).slice(-MAX_FLOW_PRINTS);
      receivedAt = now;
      notify();
    }
    return true;
  };
  const snapshot = (now: number): GatewaySnapshot => {
    const bookCurrent = connected && bookAt !== null && now - bookAt <= BOOK_MAX_AGE_MS;
    const tradesCurrent = connected && tradesAt !== null && now - tradesAt <= TRADE_MAX_AGE_MS;
    const status: GatewayStatus = !connected ?
      issue ? "DEGRADED" : "CONNECTING" :
      bookCurrent && tradesCurrent ? "LIVE" :
      now - connectedAt >= BOOK_MAX_AGE_MS ? "DEGRADED" : "CONNECTING";
    return {
      kind: "VETO_MARKET_GATEWAY_V1", transport: "SERVER_WS",
      venue: feed.venue, base: feed.base, symbol: feed.symbol,
      exchangeSymbol: feed.exchangeSymbol, quote: feed.quote, quality: feed.quality,
      sourceKey, status, issue, connected, revision, epoch,
      receivedAt, bookAt, tradesAt, bookCurrent, tradesCurrent,
      book: bookCurrent ? book : null,
      trades: tradesCurrent ? [...latest] : [],
      bookHistory: bookCurrent ? [...bookHistory] : [],
      depthFrames: bookCurrent ? [...frames.filter(f => f.observedAt >= now - WINDOW_MS)] : [],
      flowPrints: tradesCurrent ? [...prints.filter(t => t.time >= now - WINDOW_MS)] : [],
      session: { startedAt, buyQuote, sellQuote, tradeCount },
      exchangeClockOffsetMs: clockOffset, checkedAt: now, authorizesTrade: false,
    };
  };
  const subscribe = (listener: (revision: number) => void): (() => void) => {
    if (listeners.size >= 64) throw Error("GATEWAY_FANOUT_LIMIT");
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  };
  return { connect, disconnect, ingest, snapshot, subscribe };
}
