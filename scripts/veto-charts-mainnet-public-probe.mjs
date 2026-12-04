#!/usr/bin/env node
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_AGE_MS = 3000;
const TIMEOUT_MS = 6000;
const VENUES = ["Binance", "Bybit", "OKX", "Hyperliquid"];

class ProbeError extends Error {
  constructor(code, httpStatus) {
    super(code);
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

function requireEvidence(condition, code) {
  if (!condition) throw new ProbeError(code);
}

async function publicJson(fetcher, url, body) {
  let response;
  try {
    response = await fetcher(url, {
      method: body ? "POST" : "GET",
      ...(body && { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    throw new ProbeError(error?.name === "TimeoutError" ? "TIMEOUT" : "NETWORK_UNAVAILABLE");
  }
  if (!response.ok) {
    const code = {
      403: "FORBIDDEN", 451: "RESTRICTED_REGION", 429: "RATE_LIMITED", 418: "RATE_LIMITED",
    }[response.status] ?? "HTTP_ERROR";
    throw new ProbeError(code, response.status);
  }
  requireEvidence(/^application\/(?:[\w.+-]+\+)?json(?:\s*;|$)/i.test(response.headers.get("content-type") ?? ""),
    "NON_JSON_RESPONSE");
  const advertised = response.headers.get("content-length");
  requireEvidence(advertised === null || Number(advertised) <= MAX_BYTES, "RESPONSE_TOO_LARGE");
  requireEvidence(response.body, "INVALID_RESPONSE");
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel().catch(() => {});
        throw new ProbeError("RESPONSE_TOO_LARGE");
      }
      chunks.push(decoder.decode(value, { stream: true }));
    }
    chunks.push(decoder.decode());
    return JSON.parse(chunks.join(""));
  } catch (error) {
    if (error instanceof ProbeError) throw error;
    if (error?.name === "TimeoutError") throw new ProbeError("TIMEOUT");
    throw new ProbeError("INVALID_RESPONSE");
  } finally {
    reader.releaseLock();
  }
}

function decimalUnits(value) {
  if (typeof value !== "string" || !/^(?:0|[1-9][0-9]{0,17})(?:\.[0-9]{1,18})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(18, "0"));
}

function positiveDecimal(value) {
  const n = decimalUnits(value);
  return n !== null && n > 0n;
}

function orderBook(symbol, bid, ask, time, provenance) {
  const bidUnits = decimalUnits(bid);
  const askUnits = decimalUnits(ask);
  requireEvidence(bidUnits !== null && askUnits !== null && bidUnits > 0n && askUnits > bidUnits,
    "INVALID_QUOTE");
  return { symbol, bid, ask, time, provenance };
}

function increments(tickSize, quantityStep) {
  requireEvidence(positiveDecimal(tickSize) && positiveDecimal(quantityStep), "INVALID_INCREMENTS");
  return { tickSize, quantityStep };
}

function validatedTime(value) {
  const ms = typeof value === "string" && /^[0-9]{13}$/.test(value) ? Number(value) : value;
  requireEvidence(Number.isSafeInteger(ms) && ms > 0, "INVALID_TIMESTAMP");
  return ms;
}

async function binanceSpec(isPerp, fetcher) {
  const base = isPerp ? "https://fapi.binance.com/fapi/v1" : "https://api.binance.com/api/v3";
  const request = url => publicJson(fetcher, base + url);
  const meta = await request(isPerp ? "/exchangeInfo" : "/exchangeInfo?symbol=BTCUSDT");
  const market = meta?.symbols?.find(x => x?.symbol === "BTCUSDT");
  requireEvidence(market?.status === "TRADING" && market.baseAsset === "BTC" && market.quoteAsset === "USDT" &&
    (isPerp ? market.contractType === "PERPETUAL" && market.marginAsset === "USDT" : market.isSpotTradingAllowed === true),
    "INSTRUMENT_UNVERIFIED");
  const filter = type => market.filters?.find(x => x?.filterType === type);
  return {
    symbol: "BTCUSDT",
    spec: increments(filter("PRICE_FILTER")?.tickSize, filter("LOT_SIZE")?.stepSize),
    readBook: async started => {
      const quote = await request("/ticker/bookTicker?symbol=BTCUSDT");
      requireEvidence(quote?.symbol === "BTCUSDT", "QUOTE_INSTRUMENT_MISMATCH");
      return orderBook("BTCUSDT", quote.bidPrice, quote.askPrice,
        isPerp ? validatedTime(quote.time) : started,
        isPerp ? "EXCHANGE_BOOK" : "REQUEST_STARTED");
    },
  };
}

async function bybitSpec(isPerp, fetcher) {
  const category = isPerp ? "linear" : "spot";
  const request = path => publicJson(fetcher, "https://api.bybit.com/v5/market/" + path + "?category=" + category + "&symbol=BTCUSDT");
  const meta = await request("instruments-info");
  requireEvidence(meta?.retCode === 0 && meta.result?.category === category, "INSTRUMENT_UNVERIFIED");
  const market = meta.result.list?.find(x => x?.symbol === "BTCUSDT");
  requireEvidence(market?.status === "Trading" && market.baseCoin === "BTC" && market.quoteCoin === "USDT" &&
    (!isPerp || market.contractType === "LinearPerpetual" && market.settleCoin === "USDT"), "INSTRUMENT_UNVERIFIED");
  return {
    symbol: "BTCUSDT",
    spec: increments(market.priceFilter?.tickSize,
      isPerp ? market.lotSizeFilter?.qtyStep : market.lotSizeFilter?.basePrecision),
    readBook: async () => {
      const payload = await request("tickers");
      requireEvidence(payload?.retCode === 0 && payload.result?.category === category, "QUOTE_INSTRUMENT_MISMATCH");
      const quote = payload.result.list?.find(x => x?.symbol === "BTCUSDT");
      requireEvidence(quote, "QUOTE_INSTRUMENT_MISMATCH");
      return orderBook("BTCUSDT", quote.bid1Price, quote.ask1Price,
        validatedTime(payload.time), "EXCHANGE_RESPONSE");
    },
  };
}

async function okxSpec(isPerp, fetcher) {
  const type = isPerp ? "SWAP" : "SPOT";
  const symbol = isPerp ? "BTC-USDT-SWAP" : "BTC-USDT";
  const request = path => publicJson(fetcher, "https://openapi.okx.com/api/v5/" + path);
  const meta = await request("public/instruments?instType=" + type + "&instId=" + symbol);
  requireEvidence(meta?.code === "0", "INSTRUMENT_UNVERIFIED");
  const market = meta.data?.find(x => x?.instId === symbol);
  requireEvidence(market?.state === "live" && market.instType === type &&
    (isPerp ? market.settleCcy === "USDT" && market.ctType === "linear" :
      market.baseCcy === "BTC" && market.quoteCcy === "USDT"), "INSTRUMENT_UNVERIFIED");
  const spec = increments(market.tickSz, market.lotSz);
  if (isPerp) {
    requireEvidence(positiveDecimal(market.ctVal) && market.ctValCcy === "BTC", "INVALID_CONTRACT_VALUE");
    spec.contractValue = market.ctVal;
    spec.contractValueCurrency = market.ctValCcy;
  }
  return {
    symbol,
    spec,
    readBook: async () => {
      const payload = await request("market/ticker?instId=" + symbol);
      requireEvidence(payload?.code === "0", "QUOTE_INSTRUMENT_MISMATCH");
      const quote = payload.data?.find(x => x?.instId === symbol && x.instType === type);
      requireEvidence(quote, "QUOTE_INSTRUMENT_MISMATCH");
      return orderBook(symbol, quote.bidPx, quote.askPx, validatedTime(quote.ts), "EXCHANGE_TICKER");
    },
  };
}

async function hyperliquidSpec(isPerp, fetcher) {
  // Hyperliquid's public information endpoint uses POST for read operations.
  const info = body => publicJson(fetcher, "https://api.hyperliquid.xyz/info", body);
  const meta = await info({ type: isPerp ? "meta" : "spotMeta" });
  let symbol;
  let identifier;
  let sizeDecimals;
  if (isPerp) {
    const market = meta?.universe?.find(x => x?.name === "BTC" && x.isDelisted !== true);
    requireEvidence(market, "INSTRUMENT_UNVERIFIED");
    symbol = identifier = market.name;
    sizeDecimals = market.szDecimals;
  } else {
    // Discover the current listing rather than hard-coding an @ index or using a perp symbol.
    const base = meta?.tokens?.find(x => x?.name === "HYPE");
    const quote = meta?.tokens?.find(x => x?.name === "USDC");
    requireEvidence(Number.isInteger(base?.index) && Number.isInteger(quote?.index), "INSTRUMENT_UNVERIFIED");
    const market = meta?.universe?.find(x => x?.tokens?.length === 2 &&
      x.tokens[0] === base.index && x.tokens[1] === quote.index);
    requireEvidence(market && /^@\d+$/.test(market.name) && market.name === "@" + market.index,
      "INSTRUMENT_UNVERIFIED");
    symbol = "HYPE/USDC";
    identifier = market.name;
    sizeDecimals = base.szDecimals;
  }
  requireEvidence(Number.isInteger(sizeDecimals) && sizeDecimals >= 0 && sizeDecimals <= 18, "INVALID_INCREMENTS");
  return {
    symbol,
    // Hyperliquid prices use a significant-digit rule rather than one fixed tick.
    spec: { marketId: identifier, sizeDecimals },
    readBook: async () => {
      const book = await info({ type: "l2Book", coin: identifier });
      requireEvidence(book?.coin === identifier && book.levels?.length === 2, "QUOTE_INSTRUMENT_MISMATCH");
      return orderBook(symbol, book.levels[0]?.[0]?.px, book.levels[1]?.[0]?.px,
        validatedTime(book.time), "EXCHANGE_BOOK");
    },
  };
}

const builders = { Binance: binanceSpec, Bybit: bybitSpec, OKX: okxSpec, Hyperliquid: hyperliquidSpec };

async function observe(venue, isPerp, fetcher, now) {
  const row = { venue, market: isPerp ? "PERPETUAL" : "SPOT" };
  let stage = "INSTRUMENT";
  try {
    const { symbol, spec, readBook } = await builders[venue](isPerp, fetcher);
    Object.assign(row, { symbol, spec });
    stage = "QUOTE";
    const started = now();
    const quote = await readBook(started);
    const finished = now();
    row.timing = {
      requestDurationMs: finished - started,
      observedAgeMs: finished - quote.time,
      provenance: quote.provenance,
    };
    requireEvidence(row.timing.requestDurationMs >= 0 && row.timing.observedAgeMs >= 0, "CLOCK_SKEW");
    requireEvidence(row.timing.requestDurationMs <= MAX_AGE_MS && row.timing.observedAgeMs <= MAX_AGE_MS, "STALE_QUOTE");
    return {
      ...row, status: "OBSERVED", quote: {
        bid: quote.bid, ask: quote.ask, atMs: quote.time, provenance: quote.provenance,
        ageMs: finished - quote.time,
      },
    };
  } catch (error) {
    return {
      ...row, status: "UNVERIFIED", stage,
      code: error instanceof ProbeError ? error.code : "INVALID_RESPONSE",
      ...(error instanceof ProbeError && error.httpStatus !== undefined && { httpStatus: error.httpStatus }),
    };
  }
}

export async function runMainnetPublicProbes({ fetcher = fetch, now = Date.now } = {}) {
  const startedAtMs = now();
  // Run venues concurrently, each with at most one request in flight.
  const results = await Promise.all(VENUES.map(async venue => {
    const spot = await observe(venue, false, fetcher, now);
    // The Binance spot and USD-M APIs use distinct hosts. When other venues
    // rate-limit on a shared host, do not request its second product.
    if (venue !== "Binance" && spot.code === "RATE_LIMITED") {
      return [spot, {
        venue, market: "PERPETUAL", status: "UNVERIFIED", stage: "BEFORE_REQUEST",
        code: "RATE_LIMITED", httpStatus: spot.httpStatus,
      }];
    }
    return [spot, await observe(venue, true, fetcher, now)];
  }));
  return { scope: "PUBLIC_MAINNET_MARKET_DATA", startedAtMs, finishedAtMs: now(), rows: results.flat() };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const report = await runMainnetPublicProbes();
  console.log(JSON.stringify(report, null, 2));
  if (report.rows.some(x => x.status !== "OBSERVED")) process.exitCode = 2;
}
