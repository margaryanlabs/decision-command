/**
 * VETO Charts V67: public derivatives context, read-only.
 * No portfolio, trading or Decision Engine authority. Snapshot, not historical evidence.
 * The quote value and funding cadence are venue-specific: never sum OI, compare
 * funding rates as if their time windows matched, or use it in historical Replay.
 */
export type DerivativesSymbol = "BTC" | "ETH" | "SOL";
export type DerivativesVenue = "Hyperliquid" | "Binance" | "Bybit";
export type DerivativesRow = {
  venue: DerivativesVenue;
  symbol: DerivativesSymbol;
  instrument: string;
  quote: "USD" | "USDT";
  markPrice: number;
  openInterestBase: number | null;
  openInterestNotional: number;
  fundingRate: number;
  fundingPeriod: "1h" | "VENUE_DEFINED";
  observedAt: number;
  timeProvenance: "EXCHANGE" | "RECEIVED";
  source: string;
};
export type DerivativesEnvelope = {
  kind: "VETO_DERIVATIVES_V1";
  symbol: DerivativesSymbol;
  checkedAt: number;
  rows: DerivativesRow[];
  unavailable: DerivativesVenue[];
  tradingAuthorized: false;
  replayEvidence: false;
};
export const DERIVATIVES_MAX_AGE_MS = 120_000;
const VENUES: readonly DerivativesVenue[] = ["Hyperliquid", "Binance", "Bybit"];
const isObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const decimal = (v: unknown, zeroAllowed = false): number | null => {
  if (typeof v !== "string" || !/^-?(?:\d+)(?:\.\d+)?$/.test(v)) return null;
  const n = Number(v);
  return Number.isFinite(n) && (zeroAllowed ? n >= 0 : n > 0) ? n : null;
};
const rate = (v: unknown): number | null => {
  if (typeof v !== "string" || !/^-?(?:\d+)(?:\.\d+)?$/.test(v)) return null;
  const n = Number(v);
  return Number.isFinite(n) && Math.abs(n) <= 0.1 ? n : null;
};
const checkedTime = (v: unknown, now: number) =>
  typeof v === "number" && Number.isSafeInteger(v) &&
  v <= now + 5_000 && v >= now - DERIVATIVES_MAX_AGE_MS ? v : null;
const validSymbol = (v: string): v is DerivativesSymbol =>
  v === "BTC" || v === "ETH" || v === "SOL";

export function parseHyperliquidDerivatives(raw: unknown, symbol: string, receivedAt: number): DerivativesRow | null {
  if (!validSymbol(symbol) || !Array.isArray(raw) || raw["length"] !== 2 ||
      !isObject(raw[0]) || !Array.isArray(raw[1]) ||
      !Array.isArray(raw[0]["universe"])) return null;
  const universe = raw[0]["universe"] as unknown[];
  const i = universe.findIndex((entry) => isObject(entry) && entry["name"] === symbol &&
    entry["isDelisted"] !== true);
  if (i < 0 || i >= (raw[1] as unknown[]).length) return null;
  const ctx = (raw[1] as unknown[])[i];
  if (!isObject(ctx)) return null;
  const mark = decimal(ctx["markPx"]), oi = decimal(ctx["openInterest"], true), funding = rate(ctx["funding"]);
  if (mark === null || oi === null || funding === null) return null;
  const notional = mark * oi;
  if (!Number.isFinite(notional) || notional < 0) return null;
  return {
    venue: "Hyperliquid", symbol, instrument: symbol + "-PERP", quote: "USD",
    markPrice: mark, openInterestBase: oi, openInterestNotional: notional,
    fundingRate: funding, fundingPeriod: "1h", observedAt: receivedAt,
    timeProvenance: "RECEIVED", source: "Hyperliquid/info:metaAndAssetCtxs",
  };
}

export function parseBinanceDerivatives(
  premium: unknown, interest: unknown, symbol: string, now: number,
): DerivativesRow | null {
  if (!validSymbol(symbol) || !isObject(premium) || !isObject(interest)) return null;
  const instrument = symbol + "USDT";
  if (premium["symbol"] !== instrument || interest["symbol"] !== instrument) return null;
  const mark = decimal(premium["markPrice"]), oi = decimal(interest["openInterest"], true);
  const funding = rate(premium["lastFundingRate"]);
  const markAt = checkedTime(premium["time"], now), oiAt = checkedTime(interest["time"], now);
  if (mark === null || oi === null || funding === null ||
      markAt === null || oiAt === null || Math.abs(markAt - oiAt) > 60_000) return null;
  const notional = mark * oi;
  if (!Number.isFinite(notional) || notional < 0) return null;
  return {
    venue: "Binance", symbol, instrument, quote: "USDT", markPrice: mark,
    openInterestBase: oi, openInterestNotional: notional, fundingRate: funding,
    // Binance funding period can vary by contract. Never infer 8h.
    fundingPeriod: "VENUE_DEFINED", observedAt: Math.min(markAt, oiAt),
    timeProvenance: "EXCHANGE",
    source: "Binance/fapi:v1/openInterest+premiumIndex",
  };
}

export function parseBybitDerivatives(raw: unknown, symbol: string, now: number): DerivativesRow | null {
  if (!validSymbol(symbol) || !isObject(raw) || raw["retCode"] !== 0 ||
      !isObject(raw["result"]) || raw["result"]["category"] !== "linear" ||
      !Array.isArray(raw["result"]["list"]) || raw["result"]["list"].length !== 1) return null;
  const ticker = raw["result"]["list"][0] as unknown;
  if (!isObject(ticker)) return null;
  const instrument = symbol + "USDT";
  if (ticker["symbol"] !== instrument) return null;
  const observedAt = checkedTime(raw["time"], now);
  const mark = decimal(ticker["markPrice"]);
  const notional = decimal(ticker["openInterestValue"], true);
  const funding = rate(ticker["fundingRate"]);
  // Keep venue's reported quote notional: never assume all contract units match.
  if (observedAt === null || mark === null || notional === null || funding === null) return null;
  const base = decimal(ticker["openInterest"], true);
  return {
    venue: "Bybit", symbol, instrument, quote: "USDT", markPrice: mark,
    openInterestBase: base, openInterestNotional: notional, fundingRate: funding,
    fundingPeriod: "VENUE_DEFINED", observedAt, timeProvenance: "EXCHANGE",
    source: "Bybit/v5:market/tickers:linear",
  };
}

/** Exact schema, venue identity, freshness and no-authority validation for client responses. */
export function parseDerivativesEnvelope(raw: unknown, symbol: string, now: number): DerivativesEnvelope | null {
  if (!validSymbol(symbol) || !isObject(raw) || raw["kind"] !== "VETO_DERIVATIVES_V1" ||
      raw["symbol"] !== symbol || raw["tradingAuthorized"] !== false || raw["replayEvidence"] !== false ||
      !Array.isArray(raw["rows"]) || raw["rows"].length > 3 ||
      !Array.isArray(raw["unavailable"]) || raw["unavailable"].length > 3 ||
      checkedTime(raw["checkedAt"], now) === null) return null;
  const seen = new Set<DerivativesVenue>();
  const rows: DerivativesRow[] = [];
  for (const item of raw["rows"]) {
    if (!isObject(item) || !VENUES.includes(item["venue"] as DerivativesVenue) ||
        seen.has(item["venue"] as DerivativesVenue) || item["symbol"] !== symbol ||
        item["instrument"] !== (item["venue"] === "Hyperliquid" ? symbol + "-PERP" : symbol + "USDT") ||
        item["quote"] !== (item["venue"] === "Hyperliquid" ? "USD" : "USDT") ||
        typeof item["markPrice"] !== "number" || !Number.isFinite(item["markPrice"]) || item["markPrice"] <= 0 ||
        typeof item["openInterestNotional"] !== "number" ||
        !Number.isFinite(item["openInterestNotional"]) || item["openInterestNotional"] < 0 ||
        !(item["openInterestBase"] === null || typeof item["openInterestBase"] === "number" &&
          Number.isFinite(item["openInterestBase"]) && item["openInterestBase"] >= 0) ||
        typeof item["fundingRate"] !== "number" || !Number.isFinite(item["fundingRate"]) ||
        Math.abs(item["fundingRate"]) > 0.1 ||
        item["fundingPeriod"] !== (item["venue"] === "Hyperliquid" ? "1h" : "VENUE_DEFINED") ||
        item["timeProvenance"] !== (item["venue"] === "Hyperliquid" ? "RECEIVED" : "EXCHANGE") ||
        checkedTime(item["observedAt"], now) === null || typeof item["source"] !== "string" ||
        !item["source"].startsWith(String(item["venue"]) + "/")) return null;
    seen.add(item["venue"] as DerivativesVenue);
    rows.push(item as DerivativesRow);
  }
  const unavailable = raw["unavailable"] as unknown[];
  if (unavailable.some(v => !VENUES.includes(v as DerivativesVenue) || seen.has(v as DerivativesVenue)) ||
      new Set(unavailable).size !== unavailable.length || rows.length + unavailable.length !== 3)
    return null;
  return {
    kind: "VETO_DERIVATIVES_V1", symbol, checkedAt: raw["checkedAt"] as number,
    rows, unavailable: unavailable as DerivativesVenue[],
    tradingAuthorized: false, replayEvidence: false,
  };
}


/** Deterministic sign-only comparison. Not funding-rate normalization, crowding,
 * positioning, profitability or a Decision Engine score. */
export function summarizeVetoFunding(
  evidence: DerivativesEnvelope | null, now: number = Date.now(),
): { state: "WITHHELD" | "SINGLE" | "POSITIVE" | "NEGATIVE" | "DIVERGENT" | "MIXED";
    observed: number; positive: number; negative: number; flat: number } {
  const recent = (evidence?.rows ?? []).filter(row =>
    checkedTime(row.observedAt, now) !== null);
  const positive = recent.filter(row => row.fundingRate > 0).length;
  const negative = recent.filter(row => row.fundingRate < 0).length;
  const flat = recent.length - positive - negative;
  const state = recent.length === 0 ? "WITHHELD"
    : recent.length === 1 ? "SINGLE"
    : positive === recent.length ? "POSITIVE"
    : negative === recent.length ? "NEGATIVE"
    : positive > 0 && negative > 0 ? "DIVERGENT" : "MIXED";
  return {state, observed:recent.length, positive, negative, flat};
}

type PublicFetch = (url: string, init?: RequestInit) => Promise<Response>;
async function getJson(fetcher: PublicFetch, url: string, init?: RequestInit): Promise<unknown> {
  // One bounded retry for transient gateway failures only. Do not retry 429:
  // respect exchange rate limits, and never serve stale or synthetic values.
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetcher(url, { ...init, signal: AbortSignal.timeout(5_000) });
    if ([502, 503, 504].includes(response.status) && attempt === 0) {
      await new Promise<void>(resolve => setTimeout(resolve, 200));
      continue;
    }
    if (!response.ok || !response.headers.get("content-type")?.toLowerCase().includes("application/json"))
      throw Error("SOURCE_UNAVAILABLE");
    const body = await response.text();
    if (body.length > 1_500_000) throw Error("SOURCE_TOO_LARGE");
    return JSON.parse(body) as unknown;
  }
  throw Error("SOURCE_UNAVAILABLE");
}
export async function collectVetoDerivatives(
  symbol: string, now: number = Date.now(), fetcher: PublicFetch = fetch,
  venues: readonly DerivativesVenue[] = VENUES,
): Promise<DerivativesEnvelope> {
  if (!validSymbol(symbol) || !Number.isSafeInteger(now)) throw Error("UNSUPPORTED_DERIVATIVES_SYMBOL");
  const checks: Array<[DerivativesVenue, Promise<DerivativesRow | null>]> = [];
  if (venues.includes("Hyperliquid")) checks.push(["Hyperliquid",
    getJson(fetcher, "https://api.hyperliquid.xyz/info", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({type:"metaAndAssetCtxs"}),
    }).then(data => parseHyperliquidDerivatives(data, symbol, Date.now()))]);
  if (venues.includes("Binance")) checks.push(["Binance", Promise.all([
    getJson(fetcher, "https://fapi.binance.com/fapi/v1/premiumIndex?symbol=" + symbol + "USDT"),
    getJson(fetcher, "https://fapi.binance.com/fapi/v1/openInterest?symbol=" + symbol + "USDT"),
  ]).then(([premium, interest]) => parseBinanceDerivatives(premium, interest, symbol, Date.now()))]);
  if (venues.includes("Bybit")) checks.push(["Bybit",
    getJson(fetcher, "https://api.bybit.com/v5/market/tickers?category=linear&symbol=" + symbol + "USDT")
      .then(data => parseBybitDerivatives(data, symbol, Date.now()))]);
  const outcomes = await Promise.allSettled(checks.map(pair => pair[1]));
  const rows: DerivativesRow[] = [];
  const unavailable: DerivativesVenue[] = [];
  for (const venue of VENUES) {
    const i = checks.findIndex(pair => pair[0] === venue);
    const outcome = i >= 0 ? outcomes[i] : null;
    if (outcome?.status === "fulfilled" && outcome.value) rows.push(outcome.value);
    else unavailable.push(venue);
  }
  return {
    kind: "VETO_DERIVATIVES_V1", symbol, checkedAt: Date.now(),
    rows, unavailable, tradingAuthorized: false, replayEvidence: false,
  };
}
