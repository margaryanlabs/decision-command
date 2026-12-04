import {nativeCandleSpan} from "../../domain/chart-native-intervals.ts";
import {
  combineMarkets, parsePerpDexNames, parsePerpMarkets, parseSpotMarkets,
  type VetoMarket,
} from "../../domain/veto-market-catalog.ts";
import {
  binanceInstrumentId, fetchBinanceMarketListings, fetchBinanceCandles,
} from "./binance-markets.ts";
import { scalpCatalogueSymbols } from "../../domain/veto-scalp-catalogue.ts";

const INFO_URL = "https://api.hyperliquid.xyz/info";

export type Candle = {
  openTime: number;
  closeTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  trades: number;
};

export type OrderBookLevel = {
  price: number;
  size: number;
  orders: number;
};

export type OrderBookSnapshot = {
  symbol: string;
  time: number;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
};

export type MarketMicrostructure = {
  symbol: string;
  momentumScore: number;
  volatilityScore: number;
  liquidityScore: number;
  crowdingScore: number;
  orderBookImbalance: number;
  spreadBps: number;
  realizedVolPct: number;
  trendPct: number;
  opportunityScore: number;
};

type RawCandle = {
  t: number;
  T: number;
  s: string;
  i: string;
  o: string;
  h: string;
  l: string;
  c: string;
  v: string;
  n: number;
};
type RawBook = {
  coin: string;
  time: number;
  levels: Array<Array<{ px: string; sz: string; n: number }>>;
};

async function postInfo<T>(body: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(INFO_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    ...(signal ? { signal } : {}),
  });
  if (!response.ok) throw new Error(`Hyperliquid info ${response.status}`);
  return response.json() as Promise<T>;
}

export type ChartCatalogSource = "hlPerp" | "hlSpot" | "hip3" | "binanceSpot" | "binanceUsdm";
export type ChartCatalogSourceStatus =
  | "loading" | "ready" | "partial" | "restricted" | "rate-limited"
  | "timeout" | "unavailable" | "disabled";

type CatalogSourceResult = {
  markets: VetoMarket[];
  status: ChartCatalogSourceStatus;
};

export type ChartMarketCatalog = {
  markets: VetoMarket[];
  perpOk: boolean;
  spotOk: boolean;
  binanceSpotOk: boolean;
  binanceUsdmOk: boolean;
  coverageComplete: boolean;
  hip3Dexes: number;
  sources: Record<ChartCatalogSource, ChartCatalogSourceStatus>;
};

const SOURCE_TIMEOUT_MS = 10_000;
const SPOT_CATALOGUE_FALLBACK_MS = 7_000;
const SCALP_CATALOGUE_MAX_AGE_MS = 5 * 60_000;
const HIP3_TIMEOUT_MS = 15_000;
const HIP3_CONCURRENCY = 6;

function catalogFailure(error: unknown): ChartCatalogSourceStatus {
  const code = error instanceof Error ? error.message.match(/(?:HTTP_|info )(\d{3})$/)?.[1] : null;
  if (code === "451") return "restricted";
  if (code === "429") return "rate-limited";
  return "unavailable";
}

/** Enforce a deadline through both fetch and response parsing. Some transports
 * settle after cancellation, so the caller also stops waiting on abort. */
function catalogRequest<T>(
  request: (signal: AbortSignal) => Promise<T>, signal: AbortSignal,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    void Promise.resolve().then(() => {
      signal.throwIfAborted();
      return request(signal);
    }).then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

async function readBrowserBinanceSpot(deadline: AbortSignal): Promise<CatalogSourceResult> {
  const direct = AbortSignal.any([deadline, AbortSignal.timeout(SOURCE_TIMEOUT_MS)]);
  try {
    const markets = await catalogRequest(s => fetchBinanceMarketListings("spot", s), direct);
    if (markets.length) return { markets, status: "ready" };
  } catch (error) {
    deadline.throwIfAborted();
    if (error instanceof Error && /BINANCE_SOURCE_HTTP_(403|418|429|451)$/.test(error.message)) throw error;
  }

  return catalogRequest(async signal => {
    const response = await fetch("/api/charts-scalp-catalogue?venue=binance-spot", {
      signal, redirect: "error", cache: "no-store",
    });
    if (!response.ok) throw Error("BINANCE_SOURCE_HTTP_" + response.status);
    const body: unknown = await response.json();
    if (typeof body !== "object" || body === null || Array.isArray(body))
      throw Error("BINANCE_SPOT_CATALOGUE_INVALID");
    const item = body as Record<string, unknown>;
    const observedAt = typeof item["observedAt"] === "string" ? Date.parse(item["observedAt"]) : NaN;
    const age = Date.now() - observedAt;
    if (item["ok"] !== true || item["venue"] !== "binance-spot" || item["authorizesTrade"] !== false ||
      !Number.isFinite(age) || age < -5_000 || age > SCALP_CATALOGUE_MAX_AGE_MS ||
      !Array.isArray(item["symbols"]) || item["symbols"].length > 10_000)
      throw Error("BINANCE_SPOT_CATALOGUE_INVALID");

    // The Scalp endpoint admits only verified Binance Spot base+USDT listings.
    const markets = scalpCatalogueSymbols(item["symbols"]).flatMap((base): VetoMarket[] => {
      const symbol = base + "USDT";
      const coin = binanceInstrumentId("spot", symbol);
      return coin && base !== "USDT" ? [{
        coin, base, quote: "USDT", kind: "spot", venue: "Binance",
        binanceMarket: "spot", binanceSymbol: symbol, label: base + " / USDT", assetClass: "crypto",
      }] : [];
    });
    return { markets, status: markets.length ? "partial" : "unavailable" };
  }, deadline);
}

/** Discover each venue independently. Progress contains only exchange-reported
 * listings from this attempt and never certifies the freshness of candles. */
export async function fetchChartMarkets(
  signal?: AbortSignal,
  options: {
    includeBinance?: boolean;
    onProgress?: (catalog: ChartMarketCatalog) => void;
  } = {},
): Promise<ChartMarketCatalog> {
  if (signal?.aborted) throw new Error("MARKET_CATALOG_ABORTED");
  const includeBinance = options.includeBinance !== false;
  const empty = (status: ChartCatalogSourceStatus): CatalogSourceResult => ({ markets: [], status });
  const results: Record<ChartCatalogSource, CatalogSourceResult> = {
    hlPerp: empty("loading"),
    hlSpot: empty("loading"),
    hip3: empty("loading"),
    binanceSpot: empty(includeBinance ? "loading" : "disabled"),
    binanceUsdm: empty(includeBinance ? "loading" : "disabled"),
  };
  let hip3Dexes = 0;

  const snapshot = (): ChartMarketCatalog => {
    const { hlPerp, hlSpot, hip3, binanceSpot, binanceUsdm } = results;
    return {
      markets: combineMarkets(hlPerp.markets, hlSpot.markets, hip3.markets, binanceSpot.markets, binanceUsdm.markets),
      perpOk: hlPerp.markets.length > 0 || hip3.markets.length > 0,
      spotOk: hlSpot.status === "ready",
      binanceSpotOk: binanceSpot.status === "ready" || binanceSpot.status === "partial",
      binanceUsdmOk: binanceUsdm.status === "ready",
      coverageComplete: hlPerp.status === "ready" && hlSpot.status === "ready" &&
        hip3.status === "ready" && (!includeBinance ||
          (binanceSpot.status === "ready" && binanceUsdm.status === "ready")),
      hip3Dexes,
      sources: {
        hlPerp: hlPerp.status, hlSpot: hlSpot.status, hip3: hip3.status,
        binanceSpot: binanceSpot.status, binanceUsdm: binanceUsdm.status,
      },
    };
  };
  const publish = () => {
    if (!signal?.aborted) options.onProgress?.(snapshot());
  };

  const run = async (
    source: ChartCatalogSource,
    request: (deadline: AbortSignal) => Promise<CatalogSourceResult>,
    timeout = SOURCE_TIMEOUT_MS,
  ) => {
    const timer = AbortSignal.timeout(timeout);
    const deadline = signal ? AbortSignal.any([signal, timer]) : timer;
    try {
      results[source] = await request(deadline);
    } catch (error) {
      results[source] = empty(timer.aborted ? "timeout" : catalogFailure(error));
    }
    publish();
  };
  const listings = async (request: Promise<VetoMarket[]>): Promise<CatalogSourceResult> => {
    const markets = await request;
    return { markets, status: markets.length ? "ready" : "unavailable" };
  };

  const tasks = [
    run("hlPerp", deadline => listings(
      catalogRequest(s => postInfo<unknown>({ type: "meta" }, s), deadline).then(raw => parsePerpMarkets(raw)),
    )),
    run("hlSpot", deadline => listings(
      catalogRequest(s => postInfo<unknown>({ type: "spotMeta" }, s), deadline).then(parseSpotMarkets),
    )),
    run("hip3", async deadline => {
      const registry = await catalogRequest(s => postInfo<unknown>({ type: "perpDexs" }, s), deadline);
      if (!Array.isArray(registry)) return empty("unavailable");
      const names = parsePerpDexNames(registry);
      const marketsByDex: VetoMarket[][] = names.map(() => []);
      let next = 0;
      await Promise.all(Array.from({ length: Math.min(HIP3_CONCURRENCY, names.length) }, async () => {
        while (next < names.length && !deadline.aborted) {
          const index = next++;
          const dex = names[index]!;
          const perDexDeadline = AbortSignal.any([deadline, AbortSignal.timeout(SOURCE_TIMEOUT_MS)]);
          try {
            const raw = await catalogRequest(s => postInfo<unknown>({ type: "meta", dex }, s), perDexDeadline);
            marketsByDex[index] = parsePerpMarkets(raw, dex);
            if (!marketsByDex[index]!.length) continue;
            hip3Dexes++;
            results.hip3 = { markets: marketsByDex.flat(), status: "loading" };
            publish();
          } catch {
            // Other builder catalogs and the native markets can still succeed.
          }
        }
      }));
      const markets = marketsByDex.flat();
      if (registry.length <= 25 && hip3Dexes === names.length && !deadline.aborted)
        return { markets, status: "ready" };
      return { markets, status: markets.length ? "partial" : deadline.aborted ? "timeout" : "unavailable" };
    }, HIP3_TIMEOUT_MS),
  ];
  if (includeBinance) {
    tasks.push(
      run("binanceSpot", deadline => typeof window === "undefined"
        ? listings(catalogRequest(s => fetchBinanceMarketListings("spot", s), deadline))
        : readBrowserBinanceSpot(deadline),
      typeof window === "undefined" ? SOURCE_TIMEOUT_MS : SOURCE_TIMEOUT_MS + SPOT_CATALOGUE_FALLBACK_MS),
      run("binanceUsdm", deadline => listings(catalogRequest(s => fetchBinanceMarketListings("usdm", s), deadline))),
    );
  }
  await Promise.all(tasks);
  if (signal?.aborted) throw new Error("MARKET_CATALOG_ABORTED");
  const result = snapshot();
  if (!result.markets.length) throw new Error("MARKET_CATALOG_UNAVAILABLE");
  return result;
}

export async function fetchCandles(
  symbol: string,
  interval = "15m",
  limit = 96,
  signal?: AbortSignal,
): Promise<Candle[]> {
  if (symbol.startsWith("BINANCE:"))
    return fetchBinanceCandles(symbol, interval, limit, signal);
  if (limit > 500) throw new Error("UNSUPPORTED_CANDLE_REQUEST");
  return fetchHyperliquidCandleHistory(symbol, interval, limit, signal);
}

/** Bounded research history with the same venue, time and OHLCV checks as fetchCandles. */
export async function fetchHyperliquidCandleHistory(
  symbol: string,
  interval: string,
  limit: number,
  signal?: AbortSignal,
): Promise<Candle[]> {
  const intervalMs = nativeCandleSpan("hyperliquid",interval);
  if (!intervalMs || !Number.isInteger(limit) || limit < 2 || limit > 3_000 || symbol.startsWith("BINANCE:"))
    throw new Error("UNSUPPORTED_CANDLE_REQUEST");
  const endTime = Date.now();
  const startTime = endTime - intervalMs * limit;
  // A response may include the still-open current candle, but never a
  // future candle or bars outside the requested lookback. Align the lower
  // bound to the opening time of the earliest overlapping interval.
  const earliestOpen = Math.floor(startTime / intervalMs) * intervalMs;
  const rows = await postInfo<RawCandle[]>(
    {
      type: "candleSnapshot",
      req: { coin: symbol, interval, startTime, endTime },
    },
    signal,
  );
  // HTTP 200 can still carry a malformed or partial exchange response.
  // Do not silently accept an object, non-finite price or fabricated candle;
  // the chart must fail closed and recover on the next valid fetch.
  if (!Array.isArray(rows) || rows.length > limit + 2)
    throw new Error("INVALID_CANDLE_SOURCE");
  const parsed = rows.map((row) => {
    if (!row || typeof row !== "object") throw new Error("INVALID_CANDLE_SOURCE");
    // Hyperliquid echoes both the asset and interval for each candle.
    // A 200 OK response for ETH/1h must never be labelled BTC/4h, even
    // when its prices and timestamps are otherwise perfectly plausible.
    // Missing identity fields are also untrusted: reject the whole snapshot.
    if (row.s !== symbol || row.i !== interval)
      throw new Error("INVALID_CANDLE_SOURCE");
    // The exchange reports base volume as a decimal string. Number(null),
    // Number("") and Number([]) all become 0, which would silently turn a
    // missing/corrupt volume observation into a credible zero-volume candle.
    // Legitimate string "0" is still accepted below.
    if (typeof row.v !== "string" || row.v.trim() === "")
      throw new Error("INVALID_CANDLE_SOURCE");
    const candle = {
      openTime: row.t,
      closeTime: row.T,
      open: Number(row.o),
      high: Number(row.h),
      low: Number(row.l),
      close: Number(row.c),
      volume: Number(row.v),
      trades: row.n,
    };
    if (
      !Number.isSafeInteger(candle.openTime) ||
      !Number.isSafeInteger(candle.closeTime) ||
      // The exchange must not backfill a different history or send a future
      // opening under the requested source receipt. Current (unclosed) bars
      // are permitted here and filtered later by closedAutoChartCandles.
      candle.openTime < earliestOpen || candle.openTime > endTime ||
      candle.openTime % intervalMs !== 0 ||
      // A provider row claiming 4h but spanning 1h (or using an inclusive
      // end timestamp) must fail at ingestion, not be silently dropped later.
      candle.closeTime !== candle.openTime + intervalMs - 1 ||
      ![candle.open, candle.high, candle.low, candle.close].every(
        (price) => Number.isFinite(price) && price > 0
      ) ||
      candle.high < Math.max(candle.open, candle.close) ||
      candle.low > Math.min(candle.open, candle.close) ||
      candle.low > candle.high ||
      !Number.isFinite(candle.volume) || candle.volume < 0 ||
      !Number.isInteger(candle.trades) || candle.trades < 0
    ) throw new Error("INVALID_CANDLE_SOURCE");
    return candle;
  });
  // A source response must be a single strictly ordered history. Duplicated
  // or reordered bars cannot silently alter chart volume/anchors or make
  // a successful fetch look more trustworthy than the provider evidence.
  for (let index = 1; index < parsed.length; index++) {
    const current = parsed[index]!;
    const previous = parsed[index - 1]!;
    if (current.openTime <= previous.openTime)
      throw new Error("INVALID_CANDLE_SOURCE");
  }
  return parsed;
}

/** Top ten displayed levels per side; quote notional, not guaranteed executable liquidity.
 * The caller supplies the clock so historical fixtures and live receipts use the same policy. */
export function measureOrderBookDepth(symbol: string, book: OrderBookSnapshot, now: number) {
  if (!book || book.symbol !== symbol || !Number.isSafeInteger(now) || now <= 0 ||
      !Number.isSafeInteger(book.time) || book.time <= 0 ||
      book.time > now || now - book.time > 30_000 ||
      !Array.isArray(book.bids) || !Array.isArray(book.asks) ||
      book.bids.length === 0 || book.asks.length === 0 ||
      book.bids.length > 100 || book.asks.length > 100) return null;
  const validSide = (levels: OrderBookLevel[], bid: boolean) => levels.every((level, i) =>
    level && Number.isFinite(level.price) && level.price > 0 &&
    Number.isFinite(level.size) && level.size > 0 &&
    Number.isSafeInteger(level.orders) && level.orders > 0 &&
    (i === 0 || (bid ? levels[i-1]!.price > level.price : levels[i-1]!.price < level.price)));
  if (!validSide(book.bids, true) || !validSide(book.asks, false)) return null;
  const bestBid = book.bids[0]!.price, bestAsk = book.asks[0]!.price;
  if (bestBid >= bestAsk) return null;
  const mid = bestBid + (bestAsk - bestBid) / 2;
  const spreadBps = ((bestAsk - bestBid) / mid) * 10_000;
  const bidDepth = book.bids.slice(0, 10).reduce((sum, level) => sum + level.price * level.size, 0);
  const askDepth = book.asks.slice(0, 10).reduce((sum, level) => sum + level.price * level.size, 0);
  const totalDepth = bidDepth + askDepth;
  if (![mid, spreadBps, bidDepth, askDepth, totalDepth].every(Number.isFinite) ||
      bidDepth <= 0 || askDepth <= 0 || totalDepth <= 0) return null;
  return {symbol, observedAt:book.time, bestBid, bestAsk, mid, spreadBps, bidDepth, askDepth,
    totalDepth, orderBookImbalance:(bidDepth - askDepth) / totalDepth,
    bidLevels:Math.min(book.bids.length,10),askLevels:Math.min(book.asks.length,10),
    authorizesTrade:false as const};
}

export async function fetchOrderBook(symbol: string, signal?: AbortSignal): Promise<OrderBookSnapshot> {
  // The existing Hyperliquid book adapter cannot be used as Binance evidence.
  if (symbol.startsWith("BINANCE:")) throw new Error("BINANCE_BOOK_NOT_CONNECTED");
  const book = await postInfo<RawBook>({ type: "l2Book", coin: symbol }, signal);
  if (!book || book.coin !== symbol || !Array.isArray(book.levels) ||
      book.levels.length !== 2 || !book.levels.every(Array.isArray))
    throw new Error("INVALID_ORDER_BOOK_SOURCE");
  const parse = (levels: RawBook["levels"][number]) =>
    levels.map((level) => {
      if (!level || typeof level.px !== "string" || typeof level.sz !== "string" ||
          !/^[0-9]+(?:\.[0-9]+)?$/.test(level.px) ||
          !/^[0-9]+(?:\.[0-9]+)?$/.test(level.sz))
        throw new Error("INVALID_ORDER_BOOK_SOURCE");
      return {price:Number(level.px),size:Number(level.sz),orders:level.n};
    });
  const snapshot = {symbol:book.coin,time:book.time,bids:parse(book.levels[0]!),asks:parse(book.levels[1]!)};
  if (!measureOrderBookDepth(symbol,snapshot,Date.now())) throw new Error("INVALID_ORDER_BOOK_SOURCE");
  return snapshot;
}

function clamp(value: number, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value));
}

function pctChange(from: number, to: number) {
  return from > 0 ? ((to - from) / from) * 100 : 0;
}

export function computeMicrostructure(
  symbol: string,
  candles: Candle[],
  book: OrderBookSnapshot,
  fundingRate: number,
): MarketMicrostructure {
  const closes = candles.map((c) => c.close).filter(Number.isFinite);
  const last = closes.at(-1) ?? 0;
  const anchor = closes[Math.max(0, closes.length - 16)] ?? last;
  const trendPct = pctChange(anchor, last);

  const returns = closes.slice(1).map((close, index) => pctChange(closes[index] ?? close, close));
  const mean = returns.length ? returns.reduce((sum, r) => sum + r, 0) / returns.length : 0;
  const variance = returns.length
    ? returns.reduce((sum, r) => sum + (r - mean) ** 2, 0) / returns.length
    : 0;
  const realizedVolPct = Math.sqrt(variance) * Math.sqrt(Math.max(1, returns.length));

  const depth = measureOrderBookDepth(symbol,book,Date.now());
  if (!depth) throw new Error("INVALID_ORDER_BOOK_EVIDENCE");
  const {spreadBps,totalDepth,orderBookImbalance} = depth;

  const momentumScore = Math.round(clamp(50 + trendPct * 7 + orderBookImbalance * 18));
  const volatilityScore = Math.round(clamp(realizedVolPct * 14));
  const liquidityScore = Math.round(
    clamp(100 - spreadBps * 6 + Math.log10(Math.max(1, totalDepth)) * 5),
  );
  const crowdingScore = Math.round(
    clamp(Math.abs(fundingRate) * 100_000 + Math.max(0, Math.abs(trendPct) - 2) * 4),
  );
  const opportunityScore = Math.round(
    clamp(
      momentumScore * 0.33 +
        liquidityScore * 0.25 +
        (100 - volatilityScore) * 0.17 +
        (100 - crowdingScore) * 0.15 +
        (50 + orderBookImbalance * 50) * 0.1,
    ),
  );

  return {
    symbol,
    momentumScore,
    volatilityScore,
    liquidityScore,
    crowdingScore,
    orderBookImbalance,
    spreadBps,
    realizedVolPct,
    trendPct,
    opportunityScore,
  };
}

export async function loadMarketIntelligence(symbol: string, fundingRate: number) {
  const [candles, orderBook] = await Promise.all([
    fetchCandles(symbol, "15m", 96),
    fetchOrderBook(symbol),
  ]);
  return {
    candles,
    orderBook,
    metrics: computeMicrostructure(symbol, candles, orderBook, fundingRate),
  };
}


/** Public Hyperliquid mid quote. This is an indicative book midpoint, NOT
 * the last completed OHLCV candle, a trade, nor a guaranteed executable fill.
 * Spot instrument identity must come from verified spotMeta (@index).
 * Never substitute an unrelated perp's price for a missing Spot symbol. */
export async function fetchChartMidQuote(
  symbol: string, signal?: AbortSignal,
): Promise<number> {
  if (symbol.startsWith("BINANCE:")) throw new Error("BINANCE_MID_NOT_CONNECTED");
  if (typeof symbol !== "string" ||
      !/^(?:[A-Za-z0-9][A-Za-z0-9_.:-]{0,49}|@[0-9]{1,8})$/.test(symbol))
    throw new Error("INVALID_MID_SYMBOL");
  // HIP-3 mid prices live in the builder DEX namespace. The native allMids
  // response must never be used to invent a quote for xyz:NVDA.
  const dex = symbol.includes(":") ? symbol.slice(0, symbol.indexOf(":")) : "";
  const response = await postInfo<unknown>(
    dex ? { type: "allMids", dex } : { type: "allMids" }, signal,
  );
  if (signal?.aborted) throw new Error("MID_REQUEST_ABORTED");
  if (!response || typeof response !== "object" || Array.isArray(response) ||
      !Object.prototype.hasOwnProperty.call(response, symbol))
    throw new Error("MID_NOT_LISTED");
  const raw = (response as Record<string, unknown>)[symbol];
  if (typeof raw !== "string" || !/^(?:[0-9]+)(?:\.[0-9]+)?$/.test(raw))
    throw new Error("INVALID_MID_QUOTE");
  const mid = Number(raw);
  if (!Number.isFinite(mid) || mid <= 0)
    throw new Error("INVALID_MID_QUOTE");
  return mid;
}
