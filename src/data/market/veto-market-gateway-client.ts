import type { GatewaySnapshot } from "../../domain/veto-market-gateway-core.ts";
import type { VetoVenueFeed } from "../../domain/veto-multivenue-flow.ts";
import type { VetoLiveBook, VetoLiveTrade } from "../../domain/veto-live-market.ts";
import {
  emptyVetoMultiVenueMarket, type VetoMultiVenueState,
} from "./veto-multivenue-market-stream.ts";

const ENDPOINT = "/api/charts-market-gateway";
const MAX_RESPONSE_DELAY_MS = 5_000;
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const finitePositive = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;
const validLevel = (v: unknown, index: number, levels: unknown[], descending: boolean): boolean => {
  if (!record(v) || !finitePositive(v["price"]) || !finitePositive(v["size"]) ||
    !finitePositive(v["quoteNotional"])) return false;
  if (index === 0) return true;
  const previous = levels[index - 1];
  if (!record(previous) || !finitePositive(previous["price"])) return false;
  return descending ? previous["price"] > v["price"] : previous["price"] < v["price"];
};
const validTrade = (v: unknown, symbol: string): v is VetoLiveTrade =>
  record(v) && v["symbol"] === symbol && typeof v["id"] === "string" &&
  v["id"].startsWith(symbol + ":") && (v["side"] === "A" || v["side"] === "B") &&
  typeof v["time"] === "number" && Number.isSafeInteger(v["time"]) &&
  typeof v["quoteNotional"] === "number" && Number.isFinite(v["quoteNotional"]) &&
  v["quoteNotional"] > 0 && typeof v["price"] === "number" && Number.isFinite(v["price"]) && v["price"] > 0 &&
  typeof v["size"] === "number" && Number.isFinite(v["size"]) && v["size"] > 0;
const validBook = (v: unknown, symbol: string): v is VetoLiveBook =>
  record(v) && v["symbol"] === symbol && Number.isSafeInteger(v["observedAt"]) &&
  Array.isArray(v["bids"]) && Array.isArray(v["asks"]) &&
  v["bids"].length > 0 && v["bids"].length <= 50 &&
  v["asks"].length > 0 && v["asks"].length <= 50 &&
  v["bids"].every((level,index,levels) => validLevel(level,index,levels,true)) &&
  v["asks"].every((level,index,levels) => validLevel(level,index,levels,false)) &&
  v["bids"][0].price < v["asks"][0].price;

/** Only an exact venue+instrument+quote+quality server packet can paint Scalp. */
export function projectMarketGatewaySnapshot(feed: VetoVenueFeed, raw: unknown,
  now = Date.now()): VetoMultiVenueState {
  if (!record(raw) || raw["ok"] !== true || raw["kind"] !== "VETO_MARKET_GATEWAY_V1" ||
    raw["transport"] !== "SERVER_WS" || raw["venue"] !== feed.venue ||
    raw["symbol"] !== feed.symbol || raw["base"] !== feed.base ||
    raw["exchangeSymbol"] !== feed.exchangeSymbol || raw["quote"] !== feed.quote ||
    raw["quality"] !== feed.quality || raw["authorizesTrade"] !== false ||
    typeof raw["checkedAt"] !== "number" ||
    Math.abs(now - raw["checkedAt"]) > MAX_RESPONSE_DELAY_MS ||
    !["CONNECTING", "LIVE", "DEGRADED"].includes(String(raw["status"])))
    throw Error("GATEWAY_SOURCE_OR_FRESHNESS_MISMATCH");
  const source = raw as GatewaySnapshot & {ok: true};
  const fresh = (time: number) => time >= now - 15_000 && time <= now + MAX_RESPONSE_DELAY_MS;
  const currentBook = source.bookCurrent === true &&
    validBook(source.book, feed.symbol) && source.bookAt === source.book.observedAt &&
    fresh(source.book.observedAt);
  const currentTrades = source.tradesCurrent === true && Array.isArray(source.trades);
  const trades = currentTrades ? source.trades.filter(item => validTrade(item, feed.symbol) && fresh(item.time)) : [];
  if (source.status === "LIVE" && (!currentBook || !currentTrades || trades.length === 0))
    throw Error("GATEWAY_LIVE_EVIDENCE_INCOMPLETE");
  const frames = currentBook && Array.isArray(source.depthFrames) ?
    source.depthFrames.filter(item => validBook(item, feed.symbol)).slice(-24) : [];
  const prints = currentTrades && Array.isArray(source.flowPrints) ?
    source.flowPrints.filter(item => validTrade(item, feed.symbol)).slice(-120) : [];
  const priorBooks = currentBook && Array.isArray(source.bookHistory) ?
    source.bookHistory.filter(item => validBook(item, feed.symbol)).slice(-3) : [];
  const session = record(source.session) && typeof source.session.buyQuote === "number" &&
    typeof source.session.sellQuote === "number" && typeof source.session.tradeCount === "number" &&
    source.session.buyQuote >= 0 && source.session.sellQuote >= 0 &&
    source.session.tradeCount >= 0 ?
      {startedAt: typeof source.session.startedAt === "number" ? source.session.startedAt : null,
        buyQuote:source.session.buyQuote,sellQuote:source.session.sellQuote,
        tradeCount:source.session.tradeCount} :
      {startedAt:null,buyQuote:0,sellQuote:0,tradeCount:0};
  return {
    ...emptyVetoMultiVenueMarket(feed),
    status: source.status, venue: feed.venue, quality: feed.quality,
    issue: typeof source.issue === "string" ? source.issue : null,
    quote: feed.quote, bookCurrent: Boolean(currentBook),
    tradesCurrent: Boolean(currentTrades && trades.length > 0),
    bookAt: currentBook && typeof source.bookAt === "number" ? source.bookAt : null,
    tradesAt: currentTrades && typeof source.tradesAt === "number" ? source.tradesAt : null,
    book: currentBook ? source.book : null,
    bookHistory: priorBooks, depthFrames: frames, trades, flowPrints: prints,
    buyQuote: session.buyQuote, sellQuote: session.sellQuote,
    tradeCount: session.tradeCount, session,
  };
}

/**
 * QA opt-in only. A gateway failure does not silently open a different
 * venue's socket or invent liquidity. Production stays on existing
 * direct-venue stream unless an explicit client feature flag is set.
 */
export function connectVetoMarketGateway(
  feed: VetoVenueFeed, listener: (state: VetoMultiVenueState) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  let stopped = false, inFlight = false, controller: AbortController | null = null;
  const online = () => document.visibilityState !== "hidden" && navigator.onLine;
  const unavailable = (code: string, status: VetoMultiVenueState["status"] = "DEGRADED") =>
    listener({...emptyVetoMultiVenueMarket(feed),status,issue:code});
  async function poll() {
    if (stopped || inFlight) return;
    if (!online()) {unavailable("GATEWAY_TAB_PAUSED", "PAUSED");return;}
    inFlight = true;
    controller = new AbortController();
    const timeout = window.setTimeout(() => controller?.abort(), 4_500);
    try {
      const query = new URLSearchParams({venue: feed.venue, symbol: feed.base});
      const response = await fetch(ENDPOINT + "?" + query.toString(), {
        cache: "no-store", credentials: "same-origin", signal: controller.signal,
      });
      if (!response.ok && response.status !== 202)
        throw Error("GATEWAY_HTTP_" + response.status);
      const raw: unknown = await response.json();
      if (!stopped && online()) listener(projectMarketGatewaySnapshot(feed, raw));
    } catch {
      if (!stopped && online()) unavailable("GATEWAY_UNAVAILABLE");
    } finally {
      window.clearTimeout(timeout);
      controller = null; inFlight = false;
    }
  }
  const onState = () => { if (!online()) {
    controller?.abort(); unavailable("GATEWAY_TAB_PAUSED", "PAUSED");
  } else void poll(); };
  document.addEventListener("visibilitychange", onState);
  window.addEventListener("online", onState);
  window.addEventListener("offline", onState);
  const timer = window.setInterval(() => {void poll();}, 1_500);
  void poll();
  return () => {
    stopped = true; window.clearInterval(timer); controller?.abort();
    document.removeEventListener("visibilitychange", onState);
    window.removeEventListener("online", onState);
    window.removeEventListener("offline", onState);
  };
}
