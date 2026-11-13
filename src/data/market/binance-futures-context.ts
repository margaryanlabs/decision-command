/**
 * VETO Charts V153 — independent Binance USDⓈ-M read-only context.
 * Three source receipts are deliberately separate: a failed book must never
 * turn a funding/mark observation into a verified combined signal.
 * These are observations, NOT executable quotes or a Paper Bot model.
 */
import { parseBinanceInstrumentId } from "./binance-markets.ts";

const API = "https://fapi.binance.com";
export const BINANCE_CONTEXT_MAX_AGE_MS = 90_000;

type SourceState = "VERIFIED" | "UNAVAILABLE";
export type BinanceContextPart<T> = {
  state: SourceState;
  data: T | null;
  observedAt: number | null;
};

export type BinancePremium = {
  markPrice: number;
  indexPrice: number;
  displayedFundingRate: number;
  nextFundingTime: number;
  // Binance calls this 'lastFundingRate'; NOT evidence of a settled payment.
};
export type BinanceOpenInterest = {
  openInterestUnits: number;
};
export type BinanceDepth = {
  bestBid: number;
  bestAsk: number;
  spreadBps: number;
  bidDepthQuote: number;
  askDepthQuote: number;
  imbalance: number;
  lastUpdateId: number;
};
export type BinanceFuturesContext = {
  instrumentId: string;
  symbol: string;
  checkedAt: number;
  premium: BinanceContextPart<BinancePremium>;
  openInterest: BinanceContextPart<BinanceOpenInterest>;
  depth: BinanceContextPart<BinanceDepth>;
};

function obj(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw Error("BINANCE_CONTEXT_BAD_PAYLOAD");
  return v as Record<string, unknown>;
}
function decimal(v: unknown, positive: boolean): number {
  if (typeof v !== "string" || !/^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/.test(v))
    throw Error("BINANCE_CONTEXT_BAD_DECIMAL");
  const n = Number(v);
  if (!Number.isFinite(n) || (positive ? n <= 0 : n < 0))
    throw Error("BINANCE_CONTEXT_BAD_DECIMAL");
  return n;
}
function signedRate(v: unknown): number {
  if (typeof v !== "string" || !/^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/.test(v))
    throw Error("BINANCE_CONTEXT_BAD_FUNDING");
  const n = Number(v);
  if (!Number.isFinite(n) || Math.abs(n) > 1)
    throw Error("BINANCE_CONTEXT_BAD_FUNDING");
  return n;
}
function timestamp(v: unknown, now: number): number {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v <= 0 ||
      v > now + 5_000 || now - v > BINANCE_CONTEXT_MAX_AGE_MS)
    throw Error("BINANCE_CONTEXT_STALE");
  return v;
}
const noData = <T>(): BinanceContextPart<T> =>
  ({ state: "UNAVAILABLE", data: null, observedAt: null });

export function parseBinancePremium(payload: unknown, symbol: string, now: number):
  BinanceContextPart<BinancePremium> {
  try {
    const r = obj(payload);
    if (r["symbol"] !== symbol) throw Error("BINANCE_CONTEXT_WRONG_SYMBOL");
    const at = timestamp(r["time"], now);
    const markPrice = decimal(r["markPrice"], true);
    const indexPrice = decimal(r["indexPrice"], true);
    const displayedFundingRate = signedRate(r["lastFundingRate"]);
    if (typeof r["nextFundingTime"] !== "number" || !Number.isSafeInteger(r["nextFundingTime"]) ||
        r["nextFundingTime"] <= at || r["nextFundingTime"] > at + 48 * 3_600_000)
      throw Error("BINANCE_CONTEXT_BAD_NEXT_FUNDING");
    return { state: "VERIFIED", observedAt: at,
      data: { markPrice, indexPrice, displayedFundingRate, nextFundingTime: r["nextFundingTime"] } };
  } catch { return noData(); }
}

export function parseBinanceOpenInterest(payload: unknown, symbol: string, now: number):
  BinanceContextPart<BinanceOpenInterest> {
  try {
    const r = obj(payload);
    if (r["symbol"] !== symbol) throw Error("BINANCE_CONTEXT_WRONG_SYMBOL");
    const at = timestamp(r["time"], now);
    const openInterestUnits = decimal(r["openInterest"], false);
    return { state: "VERIFIED", observedAt: at, data: { openInterestUnits } };
  } catch { return noData(); }
}

export function parseBinanceDepth(payload: unknown, now: number):
  BinanceContextPart<BinanceDepth> {
  try {
    const r = obj(payload);
    const at = timestamp(r["T"], now);
    if (typeof r["lastUpdateId"] !== "number" || !Number.isSafeInteger(r["lastUpdateId"]) ||
        r["lastUpdateId"] <= 0 || !Array.isArray(r["bids"]) || !Array.isArray(r["asks"]))
      throw Error("BINANCE_CONTEXT_BAD_BOOK");
    if (r["bids"].length === 0 || r["asks"].length === 0 ||
        r["bids"].length > 20 || r["asks"].length > 20)
      throw Error("BINANCE_CONTEXT_BAD_BOOK");
    const parseSide = (rows: unknown[], descending: boolean) => {
      let prior = descending ? Infinity : 0;
      let value = 0;
      let top = 0;
      for (const row of rows) {
        if (!Array.isArray(row) || row.length !== 2) throw Error("BINANCE_CONTEXT_BAD_BOOK");
        const px = decimal(row[0], true);
        const qty = decimal(row[1], true);
        if (descending ? px >= prior : px <= prior) throw Error("BINANCE_CONTEXT_BAD_BOOK_ORDER");
        if (!top) top = px;
        prior = px;
        value += px * qty;
      }
      if (!Number.isFinite(value)) throw Error("BINANCE_CONTEXT_BAD_BOOK");
      return { top, value };
    };
    const bid = parseSide(r["bids"], true);
    const ask = parseSide(r["asks"], false);
    if (bid.top >= ask.top) throw Error("BINANCE_CONTEXT_CROSSED_BOOK");
    const mid = (bid.top + ask.top) / 2;
    const total = bid.value + ask.value;
    if (!Number.isFinite(total) || total <= 0) throw Error("BINANCE_CONTEXT_BAD_BOOK");
    return { state: "VERIFIED", observedAt: at, data: {
      bestBid: bid.top, bestAsk: ask.top,
      spreadBps: (ask.top - bid.top) / mid * 10_000,
      bidDepthQuote: bid.value, askDepthQuote: ask.value,
      imbalance: (bid.value - ask.value) / total,
      lastUpdateId: r["lastUpdateId"],
    } };
  } catch { return noData(); }
}

async function read(url: string, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(url, { method: "GET", ...(signal ? { signal } : {}) });
  if (!response.ok) throw Error("BINANCE_CONTEXT_HTTP_" + response.status);
  return response.json() as Promise<unknown>;
}

/** 3 requests, initiated only by the UI on demand. Non-USDM keys are rejected
 * BEFORE any request; errors never silently switch to another source. */
export async function fetchBinanceFuturesContext(
  instrumentId: string, signal?: AbortSignal,
): Promise<BinanceFuturesContext> {
  const id = parseBinanceInstrumentId(instrumentId);
  if (!id || id.kind !== "usdm") throw Error("BINANCE_CONTEXT_USDM_ONLY");
  const symbol = encodeURIComponent(id.symbol);
  const queries = [
    API + "/fapi/v1/premiumIndex?symbol=" + symbol,
    API + "/fapi/v1/openInterest?symbol=" + symbol,
    API + "/fapi/v1/depth?symbol=" + symbol + "&limit=20",
  ];
  const settled = await Promise.allSettled(queries.map(url => read(url, signal)));
  if (signal?.aborted) throw Error("BINANCE_CONTEXT_ABORTED");
  const now = Date.now();
  const value = (index: number): unknown => {
    const item = settled[index];
    return item?.status === "fulfilled" ? item.value : null;
  };
  return {
    instrumentId, symbol: id.symbol, checkedAt: now,
    premium: parseBinancePremium(value(0), id.symbol, now),
    openInterest: parseBinanceOpenInterest(value(1), id.symbol, now),
    depth: parseBinanceDepth(value(2), now),
  };
}
