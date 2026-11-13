import {
  combineMarkets, parsePerpDexNames, parsePerpMarkets, parseSpotMarkets,
  type VetoMarket,
} from "../../domain/veto-market-catalog.ts";
import {
  fetchBinanceCatalog, fetchBinanceCandles,
} from "./binance-markets.ts";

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

/** Actual exchange-listed Hyperliquid perps, spot and builder-deployed
 * HIP-3 perps. A listed contract is NOT a share or proof of chart data,
 * oracle reliability, a paper-executable market or a validated strategy.
 * Each builder DEX is discovered from perpDexs, never hardcoded. */
export async function fetchChartMarkets(
  signal?: AbortSignal,
  options: { includeBinance?: boolean } = {},
): Promise<{
  markets: VetoMarket[];
  perpOk: boolean;
  spotOk: boolean;
  binanceSpotOk: boolean;
  binanceUsdmOk: boolean;
  coverageComplete: boolean;
  hip3Dexes: number;
}> {
  // Binance integration is gated until VETO has approved commercial data-use
  // rights, CORS/rate limits and an isolated consumer read-only production path.
  const includeBinance = options.includeBinance === true;
  const [perps, spots, dexRegistry, binance] = await Promise.allSettled([
    postInfo<unknown>({ type: "meta" }, signal),
    postInfo<unknown>({ type: "spotMeta" }, signal),
    postInfo<unknown>({ type: "perpDexs" }, signal),
    includeBinance ? fetchBinanceCatalog(signal)
      : Promise.resolve({ markets: [] as VetoMarket[], spotOk: false, usdmOk: false }),
  ]);
  if (signal?.aborted) throw new Error("MARKET_CATALOG_ABORTED");
  const perpMarkets = perps.status === "fulfilled" ? parsePerpMarkets(perps.value) : [];
  const spotMarkets = spots.status === "fulfilled" ? parseSpotMarkets(spots.value) : [];
  const rawDexRegistry = dexRegistry.status === "fulfilled" && Array.isArray(dexRegistry.value)
    ? dexRegistry.value : null;
  const dexRegistryValid = rawDexRegistry !== null;
  const dexNames = rawDexRegistry ? parsePerpDexNames(rawDexRegistry) : [];
  // Bound the fan-out at the registry parser. Partial dex outages are reported
  // through coverageComplete, not silently promoted to a complete catalog.
  const dexResults = await Promise.allSettled(
    dexNames.map(dex => postInfo<unknown>({ type: "meta", dex }, signal)),
  );
  if (signal?.aborted) throw new Error("MARKET_CATALOG_ABORTED");
  const hip3Markets = dexResults.flatMap((result, index) =>
    result.status === "fulfilled"
      ? parsePerpMarkets(result.value, dexNames[index]!)
      : [],
  );
  const binanceMarkets = binance.status === "fulfilled" ? binance.value.markets : [];
  const binanceSpotOk = includeBinance && binance.status === "fulfilled" && binance.value.spotOk;
  const binanceUsdmOk = includeBinance && binance.status === "fulfilled" && binance.value.usdmOk;
  if (!perpMarkets.length && !spotMarkets.length &&
      !hip3Markets.length && !binanceMarkets.length)
    throw new Error("MARKET_CATALOG_UNAVAILABLE");
  return {
    markets: combineMarkets(perpMarkets, spotMarkets, hip3Markets, binanceMarkets),
    perpOk: perpMarkets.length > 0 || hip3Markets.length > 0,
    spotOk: spotMarkets.length > 0,
    binanceSpotOk, binanceUsdmOk,
    // A bounded fan-out that truncated a larger registry is PARTIAL, never READY.
    coverageComplete: rawDexRegistry !== null && rawDexRegistry.length <= 25 &&
      perps.status === "fulfilled" && perpMarkets.length > 0 &&
      spots.status === "fulfilled" && spotMarkets.length > 0 &&
      dexRegistryValid && dexResults.every(result => result.status === "fulfilled") &&
      (!includeBinance || (binanceSpotOk && binanceUsdmOk)),
    hip3Dexes: dexResults.filter(result => result.status === "fulfilled").length,
  };
}

export async function fetchCandles(
  symbol: string,
  interval = "15m",
  limit = 96,
  signal?: AbortSignal,
): Promise<Candle[]> {
  if (symbol.startsWith("BINANCE:"))
    return fetchBinanceCandles(symbol, interval, limit, signal);
  const intervals: Record<string, number> = {
    "1m": 60_000,
    "5m": 300_000,
    "15m": 900_000,
    "1h": 3_600_000,
    "4h": 14_400_000,
    "1d": 86_400_000,
  };
  const intervalMs = intervals[interval];
  if (!intervalMs || !Number.isInteger(limit) || limit < 2 || limit > 500)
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

export async function fetchOrderBook(symbol: string): Promise<OrderBookSnapshot> {
  // The existing Hyperliquid book adapter cannot be used as Binance evidence.
  if (symbol.startsWith("BINANCE:")) throw new Error("BINANCE_BOOK_NOT_CONNECTED");
  const book = await postInfo<RawBook>({ type: "l2Book", coin: symbol });
  const parse = (levels: RawBook["levels"][number]) =>
    levels.map((level) => ({
      price: Number(level.px),
      size: Number(level.sz),
      orders: level.n,
    }));
  return {
    symbol: book.coin,
    time: book.time,
    bids: parse(book.levels[0] ?? []),
    asks: parse(book.levels[1] ?? []),
  };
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

  const bestBid = book.bids[0]?.price ?? last;
  const bestAsk = book.asks[0]?.price ?? last;
  const mid = bestBid > 0 && bestAsk > 0 ? (bestBid + bestAsk) / 2 : last;
  const spreadBps = mid > 0 ? ((bestAsk - bestBid) / mid) * 10_000 : 0;

  const bidDepth = book.bids.slice(0, 10).reduce((sum, level) => sum + level.price * level.size, 0);
  const askDepth = book.asks.slice(0, 10).reduce((sum, level) => sum + level.price * level.size, 0);
  const totalDepth = bidDepth + askDepth;
  const orderBookImbalance = totalDepth > 0 ? (bidDepth - askDepth) / totalDepth : 0;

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
