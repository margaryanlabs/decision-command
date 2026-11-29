import {nativeCandleSpan} from "../../domain/chart-native-intervals.ts";
/**
 * Read-only Binance market adapters for VETO Charts.
 *
 * This is an independent venue-scoped candle source. No trading credentials,
 * no inference from raw tickers, and no fallback to another venue's candles.
 * Commercial/public display must remain disabled until data-use approval.
 */
import type { VetoMarket } from "../../domain/veto-market-catalog.ts";
import type { Candle } from "./market-intelligence.ts";

const SPOT_API = "https://data-api.binance.vision";
const USDM_API = "https://fapi.binance.com";
type BinanceKind = "spot" | "usdm";

const symbolPattern = /^[A-Z0-9]{3,32}$/;
const assetPattern = /^[A-Z0-9]{1,24}$/;


export function binanceInstrumentId(kind: BinanceKind, symbol: string): string | null {
  return symbolPattern.test(symbol)
    ? `BINANCE:${kind === "spot" ? "SPOT" : "USDM"}:${symbol}` : null;
}

export function parseBinanceInstrumentId(id: string): {
  kind: BinanceKind; symbol: string;
} | null {
  if (typeof id !== "string") return null;
  const match = /^BINANCE:(SPOT|USDM):([A-Z0-9]{3,32})$/.exec(id);
  return match ? {
    kind: match[1] === "SPOT" ? "spot" : "usdm",
    symbol: match[2]!,
  } : null;
}

/** Never derive base/quote by splitting BTCUSDT: trust only exchangeInfo. */
export function parseBinanceExchangeInfo(payload: unknown, kind: BinanceKind): VetoMarket[] {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return [];
  const symbols = (payload as { symbols?: unknown }).symbols;
  if (!Array.isArray(symbols) || symbols.length > 25_000) return [];
  const result: VetoMarket[] = [];
  const seen = new Set<string>();
  for (const raw of symbols) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const row = raw as {
      symbol?: unknown; baseAsset?: unknown; quoteAsset?: unknown;
      status?: unknown; contractType?: unknown; isSpotTradingAllowed?: unknown;
      underlyingType?: unknown;filters?:unknown;
    };
    if (row.status !== "TRADING" ||
        typeof row.symbol !== "string" || !symbolPattern.test(row.symbol) ||
        typeof row.baseAsset !== "string" || !assetPattern.test(row.baseAsset) ||
        typeof row.quoteAsset !== "string" || !assetPattern.test(row.quoteAsset) ||
        row.baseAsset === row.quoteAsset) continue;
    if (kind === "spot" && row.isSpotTradingAllowed === false) continue;
    // Quarterly contracts and non-coin futures require different margin,
    // events, position and oracle rules; do not misclassify them as crypto perps.
    if (kind === "usdm" && (row.contractType !== "PERPETUAL" ||
        (row.underlyingType != null && row.underlyingType !== "COIN"))) continue;
    const coin = binanceInstrumentId(kind, row.symbol);
    if (!coin || seen.has(coin)) continue;
    seen.add(coin);
    const priceFilter=Array.isArray(row.filters)?row.filters.find((item:unknown)=>item&&typeof item==="object"&&(item as {filterType?:unknown}).filterType==="PRICE_FILTER"):null;
    const rawTick=(priceFilter as {tickSize?:unknown}|null)?.tickSize;
    const tickSize=typeof rawTick==="string"&&/^\d+(?:\.\d{1,18})?$/.test(rawTick)&&Number(rawTick)>0?rawTick:undefined;
    result.push({
      coin, base: row.baseAsset, quote: row.quoteAsset,
      kind: kind === "spot" ? "spot" : "perp",
      venue: "Binance", binanceMarket: kind,
      binanceSymbol: row.symbol, assetClass: "crypto",
      ...(tickSize===undefined?{}:{tickSize}),
      label: row.baseAsset + " / " + row.quoteAsset,
    });
  }
  return result;
}

async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(url, { method: "GET", ...(signal ? { signal } : {}) });
  if (!response.ok) throw new Error(`BINANCE_SOURCE_HTTP_${response.status}`);
  return response.json() as Promise<unknown>;
}

export async function fetchBinanceMarketListings(
  kind: BinanceKind, signal?: AbortSignal,
): Promise<VetoMarket[]> {
  const url = kind === "spot"
    ? SPOT_API + "/api/v3/exchangeInfo"
    : USDM_API + "/fapi/v1/exchangeInfo";
  return parseBinanceExchangeInfo(await getJson(url, signal), kind);
}

export async function fetchBinanceCatalog(signal?: AbortSignal): Promise<{
  markets: VetoMarket[]; spotOk: boolean; usdmOk: boolean;
}> {
  const [spot, usdm] = await Promise.allSettled([
    fetchBinanceMarketListings("spot", signal),
    fetchBinanceMarketListings("usdm", signal),
  ]);
  if (signal?.aborted) throw new Error("BINANCE_CATALOG_ABORTED");
  const spotMarkets = spot.status === "fulfilled" ? spot.value : [];
  const usdmMarkets = usdm.status === "fulfilled" ? usdm.value : [];
  return {
    markets: [...spotMarkets, ...usdmMarkets],
    spotOk: spotMarkets.length > 0,
    usdmOk: usdmMarkets.length > 0,
  };
}

const validPrice = (value: unknown): number => {
  if (typeof value !== "string" || value.trim() === "") throw new Error("INVALID_BINANCE_CANDLE");
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) throw new Error("INVALID_BINANCE_CANDLE");
  return number;
};

export async function fetchBinanceCandles(
  instrumentId: string, interval: string, limit: number, signal?: AbortSignal,
): Promise<Candle[]> {
  const instrument = parseBinanceInstrumentId(instrumentId);
  const span = instrument ? nativeCandleSpan(instrument.kind==="spot"?"binance-spot":"binance-usdm",interval) : null;
  if (!instrument || !span || !Number.isInteger(limit) || limit < 2 || limit > 500)
    throw new Error("UNSUPPORTED_BINANCE_CANDLE_REQUEST");
  const endTime = Date.now();
  const earliestOpen = Math.floor((endTime - span * (limit + 2)) / span) * span;
  const root = instrument.kind === "spot" ? SPOT_API : USDM_API;
  const route = instrument.kind === "spot" ? "/api/v3/klines" : "/fapi/v1/klines";
  const params = new URLSearchParams({
    symbol: instrument.symbol, interval, limit: String(limit), endTime: String(endTime),
  });
  const raw = await getJson(root + route + "?" + params.toString(), signal);
  if (signal?.aborted) throw new Error("BINANCE_CANDLE_ABORTED");
  if (!Array.isArray(raw) || raw.length > limit + 2)
    throw new Error("INVALID_BINANCE_CANDLE");
  const result: Candle[] = raw.map((row: unknown) => {
    if (!Array.isArray(row) || row.length < 9) throw new Error("INVALID_BINANCE_CANDLE");
    const [openTime, o, h, l, c, v, closeTime, , trades] = row;
    const candle: Candle = {
      openTime, closeTime,
      open: validPrice(o), high: validPrice(h),
      low: validPrice(l), close: validPrice(c),
      // A genuine zero-volume string is valid; missing volume never becomes 0.
      volume: typeof v === "string" && v.trim() !== "" ? Number(v) : NaN,
      trades,
    };
    if (!Number.isSafeInteger(candle.openTime) ||
        !Number.isSafeInteger(candle.closeTime) ||
        candle.openTime < earliestOpen || candle.openTime > endTime ||
        candle.openTime % span !== 0 ||
        candle.closeTime !== candle.openTime + span - 1 ||
        candle.high < Math.max(candle.open, candle.close) ||
        candle.low > Math.min(candle.open, candle.close) ||
        candle.low > candle.high ||
        !Number.isFinite(candle.volume) || candle.volume < 0 ||
        !Number.isSafeInteger(candle.trades) || candle.trades < 0)
      throw new Error("INVALID_BINANCE_CANDLE");
    return candle;
  });
  for (let i = 1; i < result.length; i++)
    if (result[i]!.openTime <= result[i - 1]!.openTime)
      throw new Error("INVALID_BINANCE_CANDLE");
  return result;
}
