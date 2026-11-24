/**
 * VETO multi-venue public market observations.
 * Independent instruments, no credentials, simulated fills or cross-venue substitution.
 * Binance Futures partial depth is a top-20 snapshot. Binance Spot reconciles diff depth separately.
 * Bybit/OKX incremental books require an actual venue snapshot and ordered updates.
 */
import type { VetoLiveBook, VetoLiveLevel, VetoLiveTrade } from "./veto-live-market.ts";
import { createKrakenVenueReducer } from "./veto-kraken-venue-flow.ts";

export type VetoFlowVenue =
  "hyperliquid" | "binance-spot" | "binance-usdm" |
  "bybit-spot" | "bybit-linear" | "okx-spot" | "okx-swap" | "kraken-spot";
export type VetoFlowQuality =
  "HL_SNAPSHOT_20" | "BINANCE_SNAPSHOT_20" | "BINANCE_SEQUENCED_20" |
  "BYBIT_INCREMENTAL_UNCHECKSUMMED" | "OKX_INCREMENTAL_UNCHECKSUMMED" | "KRAKEN_CRC32_VERIFIED";
export type VetoVenueFeed = {
  venue: VetoFlowVenue; base: string; symbol: string;
  exchangeSymbol: string; quote: "USD" | "USDT";
  wsUrl: string | null; tradesWsUrl?: string; subscribe: unknown | null;
  quality: VetoFlowQuality;
};
export type VetoVenueEvent =
  { kind: "book"; book: VetoLiveBook; quality: VetoFlowQuality } |
  { kind: "trades"; trades: VetoLiveTrade[] } |
  { kind: "gap"; reason: "SEQUENCE_GAP" | "INVALID_BOOK" | "SCHEMA_ERROR" | "SNAPSHOT_UNAVAILABLE" | "CHECKSUM_MISMATCH" };
const obj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const positive = (v: unknown): number | null => {
  if (typeof v !== "string" && typeof v !== "number") return null;
  if (typeof v === "string" && !/^(?:0|[0-9]+)(?:\.[0-9]+)?$/.test(v)) return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};
const nonnegative = (v: unknown): number | null => {
  if (v === "0" || v === 0) return 0;
  return positive(v);
};
const safeTime = (v: unknown, now: number): number | null => {
  const n = typeof v === "string" && /^\d{13}$/.test(v) ? Number(v) : v;
  return Number.isSafeInteger(n) && (n as number) >= now - 45_000 &&
    (n as number) <= now + 5_000 ? n as number : null;
};
const int = (v: unknown): number | null => {
  const n = typeof v === "string" && /^\d+$/.test(v) ? Number(v) : v;
  return Number.isSafeInteger(n) && (n as number) >= 0 ? n as number : null;
};
const rows = (v: unknown, cap = 500): [number, number][] | null => {
  if (!Array.isArray(v) || v.length > cap) return null;
  const result: [number, number][] = [];
  const seen = new Set<number>();
  for (const item of v) {
    if (!Array.isArray(item) || item.length < 2) return null;
    const price = positive(item[0]), size = nonnegative(item[1]);
    if (price === null || size === null || seen.has(price)) return null;
    seen.add(price);
    result.push([price, size]);
  }
  return result;
};
const makeBook = (symbol: string, observedAt: number,
  bids: Map<number,number>, asks: Map<number,number>): VetoLiveBook | null => {
  const levels = (map: Map<number,number>, desc: boolean): VetoLiveLevel[] =>
    [...map].filter(([p,s]) => p > 0 && s > 0 && Number.isFinite(p*s))
      .sort((a,b) => desc ? b[0]-a[0] : a[0]-b[0])
      .slice(0, 50).map(([price,size]) => ({price,size,quoteNotional:price*size}));
  const b = levels(bids,true), a = levels(asks,false);
  if (!b.length || !a.length || b[0]!.price >= a[0]!.price) return null;
  return {symbol,observedAt,bids:b,asks:a};
};
const apply = (map: Map<number,number>, changes: [number,number][], reset: boolean) => {
  if (reset) map.clear();
  for (const [p,s] of changes) {
    if (s === 0) map.delete(p);
    else map.set(p,s);
  }
  if (map.size > 1_000) throw Error("DEPTH_OVERFLOW");
};
const side = (v: unknown): "A" | "B" | null =>
  v === "Buy" || v === "buy" ? "B" : v === "Sell" || v === "sell" ? "A" : null;

export function vetoVenueFeed(venue: VetoFlowVenue, base: string): VetoVenueFeed | null {
  if (!/^[A-Z0-9]{1,20}$/.test(base)) return null;
  const upper = base+"USDT", lower = upper.toLowerCase();
  const okx = base+"-USDT"+(venue === "okx-swap" ? "-SWAP" : "");
  const id = venue+":"+base;
  if (venue === "hyperliquid") return {
    venue,base,symbol:base,exchangeSymbol:base,quote:"USD",
    wsUrl:null,subscribe:null,quality:"HL_SNAPSHOT_20"
  };
  if (venue === "binance-spot") return {
    venue,base,symbol:id,exchangeSymbol:upper,quote:"USDT",
    wsUrl:"wss://data-stream.binance.vision/stream?streams="+lower+"@depth@100ms/"+lower+"@trade",
    subscribe:null,quality:"BINANCE_SEQUENCED_20",
  };
  if (venue === "binance-usdm") return {
    venue,base,symbol:id,exchangeSymbol:upper,quote:"USDT",
    wsUrl:"wss://fstream.binance.com/public/stream?streams="+lower+"@depth20@100ms",
    tradesWsUrl:"wss://fstream.binance.com/market/stream?streams="+lower+"@aggTrade",
    subscribe:null,quality:"BINANCE_SNAPSHOT_20",
  };
  if (venue === "kraken-spot") return {
    venue,base,symbol:id,exchangeSymbol:base+"/USD",quote:"USD",
    wsUrl:"wss://ws.kraken.com/v2",
    subscribe:[
      {method:"subscribe",params:{channel:"book",symbol:[base+"/USD"],depth:25,snapshot:true}},
      {method:"subscribe",params:{channel:"trade",symbol:[base+"/USD"],snapshot:false}},
    ],
    quality:"KRAKEN_CRC32_VERIFIED"
  };
  if (venue === "bybit-spot" || venue === "bybit-linear") {
    const category = venue === "bybit-spot" ? "spot" : "linear";
    return {venue,base,symbol:id,exchangeSymbol:upper,quote:"USDT",
      wsUrl:"wss://stream.bybit.com/v5/public/"+category,
      subscribe:{op:"subscribe",args:["orderbook.50."+upper,"publicTrade."+upper]},
      quality:"BYBIT_INCREMENTAL_UNCHECKSUMMED"};
  }
  if (venue !== "okx-spot" && venue !== "okx-swap") return null;
  return {venue,base,symbol:id,exchangeSymbol:okx,quote:"USDT",
    wsUrl:"wss://ws.okx.com/ws/v5/public",
    subscribe:{op:"subscribe",args:[{channel:"books",instId:okx},{channel:"trades",instId:okx}]},
    quality:"OKX_INCREMENTAL_UNCHECKSUMMED"};
}

/** Bybit requires periodic pings, while OKX expects one after a quiet interval. */
export function venueWebSocketHeartbeat(
  venue: VetoFlowVenue, now: number, lastPingAt: number, lastFrameAt: number,
): string | null {
  if ((venue === "bybit-spot" || venue === "bybit-linear") && now - lastPingAt >= 20_000)
    return '{"op":"ping"}';
  if ((venue === "okx-spot" || venue === "okx-swap") && now - Math.max(lastPingAt, lastFrameAt) >= 15_000)
    return "ping";
  return null;
}

/** Reducer deliberately has no fallback to an unrelated exchange. */
export function createVenueFlowReducer(feed: VetoVenueFeed, contractBasePerUnit = 1) {
  if (feed.venue === "kraken-spot") return createKrakenVenueReducer(feed);
  let bids = new Map<number,number>(), asks = new Map<number,number>();
  let sequence: number | null = null;
  let bybitUpdate: number | null = null;
  const reset = () => { bids=new Map(); asks=new Map(); sequence=null; bybitUpdate=null; };
  const snapshot = (bidRows: [number,number][], askRows: [number,number][],
    stamp: number, seq: number | null, isReset: boolean): VetoVenueEvent => {
    try {
      const scale = feed.venue === "okx-swap" ? contractBasePerUnit : 1;
      apply(bids,bidRows.map(([p,s]):[number,number]=>[p,s*scale]),isReset);
      apply(asks,askRows.map(([p,s]):[number,number]=>[p,s*scale]),isReset);
      const book = makeBook(feed.symbol,stamp,bids,asks);
      if (!book) {reset();return {kind:"gap",reason:"INVALID_BOOK"};}
      sequence=seq;
      return {kind:"book",book,quality:feed.quality};
    } catch {reset();return {kind:"gap",reason:"INVALID_BOOK"};}
  };
  const trades = (items: unknown[], now: number, interpret: (x:Record<string,unknown>)=>
    {id:unknown;p:unknown;s:unknown;t:unknown;side:"A"|"B"|null}|null,
    maximumBatch = 200,
  ): VetoVenueEvent | null => {
    if (items.length > maximumBatch) return null;
    const out:VetoLiveTrade[] = [];
    const dedupe = new Set<string>();
    for (const v of items) {
      if (!obj(v)) continue;
      const parsed = interpret(v);if (!parsed || !parsed.side) continue;
      const price=positive(parsed.p), rawSize=positive(parsed.s),time=safeTime(parsed.t,now);
      const size=rawSize===null?null:rawSize*contractBasePerUnit;
      if (!price || !size || !Number.isFinite(size) || !Number.isFinite(price*size) || time===null) continue;
      const sourceId=typeof parsed.id==="string"||typeof parsed.id==="number"?String(parsed.id):"";
      if (!/^[a-zA-Z0-9_.:-]{1,128}$/.test(sourceId)) continue;
      const id=feed.symbol+":"+sourceId;
      if (dedupe.has(id))continue;
      dedupe.add(id);
      out.push({id,symbol:feed.symbol,side:parsed.side,price,size,time,quoteNotional:price*size});
    }
    return out.length?{kind:"trades",trades:out}:null;
  };
  function push(raw:unknown,now:number): VetoVenueEvent | null {
    if (!obj(raw) || !Number.isFinite(contractBasePerUnit) || contractBasePerUnit<=0) return null;
    if (feed.venue === "binance-spot" || feed.venue === "hyperliquid") return null;
    if (feed.venue === "binance-usdm") {
      const event = raw["data"];
      if (!obj(event) || event["s"] !== feed.exchangeSymbol) return null;
      const stream = feed.exchangeSymbol.toLowerCase();
      if (raw["stream"] === stream + "@aggTrade" && event["e"] === "aggTrade") {
        return trades([event],now,e=>({id:e["a"],p:e["p"],s:e["q"],t:e["T"],side:e["m"]===true?"A":e["m"]===false?"B":null}));
      }
      if (raw["stream"] !== stream + "@depth20@100ms" || event["e"] !== "depthUpdate") return null;
      const bidRows=rows(event["b"],20), askRows=rows(event["a"],20);
      const id=int(event["u"]), stamp=safeTime(event["T"],now);
      if (!bidRows||!askRows||id===null||stamp===null) return {kind:"gap",reason:"SCHEMA_ERROR"};
      if (sequence!==null && id<=sequence) return null;
      return snapshot(bidRows,askRows,stamp,id,true);
    }
    if (feed.venue === "bybit-spot" || feed.venue === "bybit-linear") {
      if (raw["topic"] === "publicTrade." + feed.exchangeSymbol && Array.isArray(raw["data"])) {
        return trades(raw["data"], now, item => item["s"] === feed.exchangeSymbol && item["BT"] !== true
          ? {id: item["i"], p: item["p"], s: item["v"], t: item["T"], side: side(item["S"])}
          : null, 1_024);
      }
      if (raw["topic"] !== "orderbook.50." + feed.exchangeSymbol || !obj(raw["data"]) ||
          raw["data"]["s"] !== feed.exchangeSymbol) return null;
      const data = raw["data"];
      const bids = rows(data["b"], 50), asks = rows(data["a"], 50);
      const stamp = safeTime(raw["cts"] ?? raw["ts"], now);
      const next = int(data["seq"]), update = int(data["u"]);
      const isSnapshot = raw["type"] === "snapshot";
      if (!bids || !asks || stamp === null || next === null || update === null ||
          (!isSnapshot && raw["type"] !== "delta")) {
        reset();
        return {kind: "gap", reason: "SCHEMA_ERROR"};
      }
      if (!isSnapshot) {
        // Bybit does not document contiguous cross-sequence values for this depth stream.
        if (sequence === null || bybitUpdate === null || update === 1) {
          reset();
          return {kind: "gap", reason: "SEQUENCE_GAP"};
        }
        if (next <= sequence && update <= bybitUpdate) return null;
        if (next <= sequence || update <= bybitUpdate) {
          reset();
          return {kind: "gap", reason: "SEQUENCE_GAP"};
        }
      }
      const result = snapshot(bids, asks, stamp, next, isSnapshot);
      if (result.kind === "book") bybitUpdate = update;
      return result;
    }
    if (!obj(raw["arg"]) || raw["arg"]["instId"]!==feed.exchangeSymbol ||
        !Array.isArray(raw["data"])) return null;
    if (raw["arg"]["channel"]==="trades")
      return trades(raw["data"],now,e=>e["instId"]===feed.exchangeSymbol ?
        {id:e["tradeId"],p:e["px"],s:e["sz"],t:e["ts"],side:side(e["side"])} : null);
    if (raw["arg"]["channel"]!=="books") return null;
    const d=raw["data"][0];
    if (!obj(d))return null;
    const b=rows(d["bids"]),a=rows(d["asks"]),stamp=safeTime(d["ts"],now);
    const next=int(d["seqId"]),prev=int(d["prevSeqId"]);
    const isReset=raw["action"]==="snapshot";
    if (!b||!a||stamp===null||next===null ||(!isReset&&prev===null))
      return {kind:"gap",reason:"SCHEMA_ERROR"};
    if (!isReset && (sequence===null || prev!==sequence)) {
      reset();return {kind:"gap",reason:"SEQUENCE_GAP"};
    }
    if (!isReset && sequence!==null && next<sequence)return null;
    return snapshot(b,a,stamp,next,isReset);
  }
  return {push,reset};
}

/** Standalone observations from Bybit V5 public REST. Never inputs to the delta reducer. */
export const BYBIT_REST_FRESH_MS = 15_000;
export type BybitRestSnapshot = {
  venue: "bybit-spot" | "bybit-linear";
  exchangeSymbol: string;
  book: VetoLiveBook | null;
  trades: VetoLiveTrade[];
};

export function parseBybitRestSnapshot(
  feed: VetoVenueFeed, rawBook: unknown, rawTrades: unknown, now: number,
): BybitRestSnapshot | null {
  const venue = feed.venue;
  if (venue !== "bybit-spot" && venue !== "bybit-linear") return null;
  const category = venue === "bybit-spot" ? "spot" : "linear";
  const read = (raw: unknown) => obj(raw) && raw["retCode"] === 0 && obj(raw["result"])
    ? raw["result"] : null;
  const fresh = (value: unknown) => {
    const time = safeTime(value, now);
    return time !== null && now - time <= BYBIT_REST_FRESH_MS ? time : null;
  };

  let book: VetoLiveBook | null = null;
  const depth = read(rawBook);
  if (depth?.["s"] === feed.exchangeSymbol) {
    const stampedAt = depth["cts"] ?? depth["ts"];
    const observedAt = fresh(stampedAt === 0 ? depth["ts"] : stampedAt);
    const bids = rows(depth["b"], 50), asks = rows(depth["a"], 50);
    if (observedAt !== null && bids && asks)
      book = makeBook(feed.symbol, observedAt, new Map(bids), new Map(asks));
  }

  const tape = read(rawTrades);
  const trades: VetoLiveTrade[] = [];
  const seen = new Set<string>();
  if (tape?.["category"] === category && Array.isArray(tape["list"]) && tape["list"].length <= 24) {
    for (const item of tape["list"]) {
      if (!obj(item) || item["symbol"] !== feed.exchangeSymbol || item["isBlockTrade"] === true ||
          typeof item["execId"] !== "string" || !/^[a-zA-Z0-9_-]{1,96}$/.test(item["execId"]) ||
          seen.has(item["execId"])) continue;
      const price = positive(item["price"]), size = positive(item["size"]);
      const action = side(item["side"]), time = fresh(item["time"]);
      if (price === null || size === null || action === null || time === null || !Number.isFinite(price * size)) continue;
      seen.add(item["execId"]);
      trades.push({id: feed.symbol + ":" + item["execId"], symbol: feed.symbol,
        price, size, quoteNotional: price * size, side: action, time});
    }
  }
  trades.sort((a,b) => b.time - a.time);
  return book || trades.length ? {venue, exchangeSymbol: feed.exchangeSymbol, book, trades} : null;
}
