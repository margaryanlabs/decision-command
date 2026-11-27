/**
 * VETO LIVE V54 — source-bound public market observations.
 * Pure functions: never infer intent, probability, account activity or trade authority.
 * A book displays resting orders; trades display executions. Neither is a forecast.
 */
export type VetoLiveTrade = {
  id: string; symbol: string; side: "B" | "A"; price: number; size: number;
  time: number; quoteNotional: number;
};
export type VetoLiveLevel = { price: number; size: number; quoteNotional: number };
export type VetoLiveBook = {
  symbol: string; observedAt: number;
  bids: VetoLiveLevel[]; asks: VetoLiveLevel[];
};
export type VetoLiveEvent = {
  id: string; kind: "LARGE_PRINT" | "BOOK_IMBALANCE"; symbol: string;
  side: "B" | "A"; observedAt: number; quoteNotional: number;
  /** Clear, narrow evidence, not model-generated prose. */
  source: "HYPERLIQUID_TRADES" | "HYPERLIQUID_L2";
};
const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const positive = (v: unknown): number | null => {
  if (typeof v !== "string" && typeof v !== "number") return null;
  if (typeof v === "string" && (!v.trim() || !/^(?:[0-9]+)(?:\.[0-9]+)?$/.test(v))) return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};
const validTime = (v: unknown, now: number, maxAgeMs = 30_000): v is number =>
  Number.isSafeInteger(v) && (v as number) <= now + 5_000 &&
  (v as number) >= now - maxAgeMs;
const validSymbol = (v: string): boolean =>
  v === "PURR/USDC" || /^(?:[A-Za-z0-9][A-Za-z0-9_.:-]{0,49}|@[0-9]{1,8})$/.test(v);

/** Strict venue identity and plausible exchange timestamps; no fabricated backfill. */
export function parseVetoLiveTrades(payload: unknown, symbol: string, now: number): VetoLiveTrade[] {
  if (!validSymbol(symbol) || !record(payload) || payload["isSnapshot"] === true ||
      payload["channel"] !== "trades" ||
      !Array.isArray(payload["data"]) || payload["data"].length > 500) return [];
  const out: VetoLiveTrade[] = [];
  const seen = new Set<string>();
  for (const t of payload["data"]) {
    if (!record(t) || t["coin"] !== symbol || (t["side"] !== "A" && t["side"] !== "B") ||
        !validTime(t["time"], now)) continue;
    const price = positive(t["px"]), size = positive(t["sz"]);
    if (price == null || size == null || !Number.isFinite(price * size)) continue;
    const tradeId = typeof t["tid"] === "number" && Number.isSafeInteger(t["tid"])
      ? "tid:" + t["tid"] : typeof t["hash"] === "string" &&
      /^[a-zA-Z0-9]{8,128}$/.test(t["hash"]) ? "hash:" + t["hash"] : "raw";
    const id = [symbol, tradeId, t["time"], price, size, t["side"]].join(":");
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      id, symbol, side:t["side"] as "A" | "B",
      price, size, time:t["time"] as number, quoteNotional:price * size,
    });
  }
  return out;
}

function levels(raw: unknown, cap = 20): VetoLiveLevel[] | null {
  if (!Array.isArray(raw) || raw.length > 100) return null;
  const output: VetoLiveLevel[] = [];
  for (const v of raw.slice(0,cap)) {
    if (!record(v)) return null;
    const price = positive(v["px"]), size = positive(v["sz"]);
    if (price == null || size == null || !Number.isFinite(price * size)) return null;
    output.push({price,size,quoteNotional:price * size});
  }
  return output;
}
export function parseVetoLiveBook(payload: unknown, symbol: string, now: number): VetoLiveBook | null {
  if (!validSymbol(symbol) || !record(payload) || payload["channel"] !== "l2Book" ||
      !record(payload["data"])) return null;
  const data = payload["data"];
  if (data["coin"] !== symbol || !validTime(data["time"],now,15_000) ||
      !Array.isArray(data["levels"]) || data["levels"].length !== 2) return null;
  const bids = levels(data["levels"][0]), asks = levels(data["levels"][1]);
  if (!bids?.length || !asks?.length) return null;
  if (bids[0]!.price >= asks[0]!.price) return null; // crossed / malformed snapshot
  if (bids.some((b,i)=>i>0 && b.price >= bids[i-1]!.price) ||
      asks.some((a,i)=>i>0 && a.price <= asks[i-1]!.price)) return null;
  return {symbol,observedAt:data["time"] as number,bids,asks};
}

export function vetoBookImbalance(book: VetoLiveBook): {
  bidQuote: number; askQuote: number; buyShare: number;
} {
  const bidQuote=book.bids.slice(0,5).reduce((n,b)=>n+b.quoteNotional,0);
  const askQuote=book.asks.slice(0,5).reduce((n,a)=>n+a.quoteNotional,0);
  return {bidQuote,askQuote,buyShare:(bidQuote+askQuote)>0?bidQuote/(bidQuote+askQuote):.5};
}

/** Only dollar-quoted venues can use the explicit quote-notional alert threshold. */
export function vetoLiveEventForTrade(trade: VetoLiveTrade, quote: string): VetoLiveEvent | null {
  if (quote !== "USD" && quote !== "USDC") return null;
  if (trade.quoteNotional < 100_000) return null;
  return {id:"print:"+trade.id,kind:"LARGE_PRINT",symbol:trade.symbol,side:trade.side,
    observedAt:trade.time,quoteNotional:trade.quoteNotional,source:"HYPERLIQUID_TRADES"};
}
export function vetoLiveEventForBook(book: VetoLiveBook, quote: string): VetoLiveEvent | null {
  if (quote !== "USD" && quote !== "USDC") return null;
  const flow=vetoBookImbalance(book);
  if (flow.bidQuote+flow.askQuote < 250_000 || (flow.buyShare >= .3 && flow.buyShare <= .7))
    return null;
  // Resting liquidity is NOT an executed trade and can be cancelled.
  const side=flow.buyShare>.7?"B":"A";
  return {id:"book:"+book.symbol+":"+side+":"+book.observedAt,kind:"BOOK_IMBALANCE",
    symbol:book.symbol,side,observedAt:book.observedAt,
    quoteNotional:side==="B"?flow.bidQuote:flow.askQuote,source:"HYPERLIQUID_L2"};
}


/** Independent source age checks shared by transport and display.
 * A connected socket or a fresh receipt cannot renew an old exchange event. */
export const LIVE_MARKET_FRESH_MS=15_000;
export function liveMarketStampCurrent(stamp:number|null,now:number):boolean{
 return stamp!==null&&Number.isSafeInteger(stamp)&&stamp>0&&Number.isSafeInteger(now)&&now>0&&
   stamp>=now-LIVE_MARKET_FRESH_MS&&stamp<=now+5_000;
}
