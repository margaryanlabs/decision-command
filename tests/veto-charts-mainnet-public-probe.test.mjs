import assert from "node:assert/strict";
import test from "node:test";

import { runMainnetPublicProbes } from "../scripts/veto-charts-mainnet-public-probe.mjs";

const T = 1_794_998_000_000;
const market = "BTCUSDT";
const levels = [[{ px: "69000.10" }], [{ px: "69000.20" }]];
const jsonHeaders = { "content-type": "application/json" };
const json = value => new Response(JSON.stringify(value), { headers: jsonHeaders });
const filters = [
  { filterType: "PRICE_FILTER", tickSize: "0.10" },
  { filterType: "LOT_SIZE", stepSize: "0.00001000" },
];

function fixture(address, init) {
  const url = new URL(address);
  assert.equal(url.protocol, "https:");
  assert.equal(init.redirect, "error");
  assert.equal(init.cache, "no-store");
  assert.ok(init.signal instanceof AbortSignal);
  if (url.hostname === "api.hyperliquid.xyz") {
    assert.equal(url.pathname, "/info");
    assert.equal(init.method, "POST");
    assert.deepEqual(init.headers, { "content-type": "application/json" });
    const body = JSON.parse(init.body);
    if (body.type === "meta") return json({ universe: [{ name: "BTC", szDecimals: 5 }] });
    if (body.type === "spotMeta") return json({
      tokens: [{ name: "HYPE", index: 50, szDecimals: 2 }, { name: "USDC", index: 0, szDecimals: 8 }],
      universe: [{ name: "@55", index: 55, tokens: [50, 0] }],
    });
    assert.equal(body.type, "l2Book");
    assert.ok(["@55", "BTC"].includes(body.coin));
    return json({ coin: body.coin, time: T - 30, levels });
  }
  assert.equal(init.method, "GET");
  assert.equal(init.headers, undefined);
  assert.equal(init.body, undefined);
  const perp = url.hostname === "fapi.binance.com" || url.searchParams.get("category") === "linear" ||
    url.searchParams.get("instId") === "BTC-USDT-SWAP";
  const instrument = perp ? "BTC-USDT-SWAP" : "BTC-USDT";
  const type = perp ? "SWAP" : "SPOT";
  if (["api.binance.com", "fapi.binance.com"].includes(url.hostname)) {
    if (url.pathname.endsWith("/exchangeInfo")) return json({ symbols: [{
      symbol: market, status: "TRADING", baseAsset: "BTC", quoteAsset: "USDT", filters,
      ...(perp ? { marginAsset: "USDT", contractType: "PERPETUAL" } : { isSpotTradingAllowed: true }),
    }] });
    assert.ok(url.pathname.endsWith("/ticker/bookTicker"));
    return json({ symbol: market, bidPrice: "69000.10", askPrice: "69000.20", time: T - 20 });
  }
  if (url.hostname === "api.bybit.com") {
    const category = perp ? "linear" : "spot";
    if (url.pathname.endsWith("/instruments-info")) return json({ retCode: 0, result: { category, list: [{
      symbol: market, status: "Trading", baseCoin: "BTC", quoteCoin: "USDT", settleCoin: "USDT",
      contractType: "LinearPerpetual",
      priceFilter: { tickSize: "0.10" }, lotSizeFilter: { qtyStep: "0.001", basePrecision: "0.000001" },
    }] } });
    assert.ok(url.pathname.endsWith("/tickers"));
    return json({ retCode: 0, time: T - 10, result: {
      category, list: [{ symbol: market, bid1Price: "69000.10", ask1Price: "69000.20" }],
    } });
  }
  assert.equal(url.hostname, "openapi.okx.com");
  if (url.pathname.endsWith("/instruments")) return json({ code: "0", data: [{
    instId: instrument, instType: type, state: "live",
    ...(perp ? { settleCcy: "USDT", ctType: "linear", ctVal: "0.01", ctValCcy: "BTC" } :
      { baseCcy: "BTC", quoteCcy: "USDT" }),
    tickSz: "0.10", lotSz: "0.01",
  }] });
  assert.ok(url.pathname.endsWith("/ticker"));
  return json({ code: "0", data: [{
    instId: instrument, instType: type, bidPx: "69000.10", askPx: "69000.20", ts: String(T - 40),
  }] });
}

async function inspect(fetcher = fixture, now = () => T) {
  return (await runMainnetPublicProbes({ fetcher, now })).rows;
}

test("probes eight distinct instruments using only documented public data requests", async () => {
  const requestLog = [];
  const rows = await inspect((url, init) => {
    requestLog.push([url, init.method, init.body]);
    return fixture(url, init);
  });
  assert.equal(requestLog.length, 16);
  assert.ok(requestLog.every(([url]) => !/testnet|demo|order\/create|\/trade\//i.test(url)));
  assert.equal(rows.length, 8);
  assert.ok(rows.every(row => row.status === "OBSERVED"));
  assert.equal(rows[0].quote.provenance, "REQUEST_STARTED");
  assert.equal(rows[1].quote.provenance, "EXCHANGE_BOOK");
  assert.equal(rows[5].spec.contractValue, "0.01");
  assert.equal(rows[6].symbol, "HYPE/USDC");
  assert.equal(rows[6].spec.marketId, "@55");
  assert.equal(rows[7].symbol, "BTC");
});

test("returns restrictions and rate limits without retries, fallback, or upstream error bodies", async () => {
  const calls = [];
  const rows = await inspect((url, init) => {
    calls.push(url);
    if (url.startsWith("https://api.binance.com")) return new Response("untrusted message", { status: 451 });
    if (url.startsWith("https://api.bybit.com")) return new Response("untrusted message", { status: 429 });
    return fixture(url, init);
  });
  assert.equal(calls.filter(url => url.startsWith("https://api.binance.com")).length, 1);
  assert.equal(calls.filter(url => url.startsWith("https://api.bybit.com")).length, 1);
  assert.equal(rows[3].stage, "BEFORE_REQUEST");
  assert.deepEqual(rows.slice(0, 4).map(x => x.code), ["RESTRICTED_REGION", undefined, "RATE_LIMITED", "RATE_LIMITED"]);
  assert.equal(rows[0].httpStatus, 451);
  assert.equal(rows[2].httpStatus, 429);
  assert.ok(!JSON.stringify(rows).includes("untrusted message"));
});

test("rejects expiry products, mismatched symbols and crossed prices", async () => {
  const rows = await inspect((url, init) => {
    if (url === "https://fapi.binance.com/fapi/v1/exchangeInfo") return json({ symbols: [{
      symbol: market, status: "TRADING", baseAsset: "BTC", quoteAsset: "USDT", marginAsset: "USDT",
      contractType: "CURRENT_QUARTER", filters,
    }] });
    if (url.includes("category=spot") && url.includes("/tickers")) {
      return json({ retCode: 0, result: { category: "spot", list: [{ symbol: "ETHUSDT" }] } });
    }
    if (url.endsWith("/market/ticker?instId=BTC-USDT")) {
      return json({ code: "0", data: [{
        instId: "BTC-USDT", instType: "SPOT", bidPx: "69000.21", askPx: "69000.20", ts: String(T),
      }] });
    }
    return fixture(url, init);
  });
  assert.deepEqual([rows[1].code, rows[2].code, rows[4].code],
    ["INSTRUMENT_UNVERIFIED", "QUOTE_INSTRUMENT_MISMATCH", "INVALID_QUOTE"]);
});

test("never marks stale, future, or unobserved quotes as available", async () => {
  const rows = await inspect((url, init) => {
    if (url.startsWith("https://fapi.binance.com") && url.includes("bookTicker")) {
      return json({ symbol: market, bidPrice: "69000.10", askPrice: "69000.20", time: T + 1 });
    }
    if (url.includes("category=linear") && url.includes("/tickers")) {
      return json({ retCode: 0, time: T - 4000, result: {
        category: "linear", list: [{ symbol: market, bid1Price: "69000.10", ask1Price: "69000.20" }],
      } });
    }
    if (url.startsWith("https://openapi.okx.com/")) throw new Error("private transport detail");
    return fixture(url, init);
  });
  assert.deepEqual(rows.slice(0, 6).map(x => x.code),
    [undefined, "CLOCK_SKEW", undefined, "STALE_QUOTE", "NETWORK_UNAVAILABLE", "NETWORK_UNAVAILABLE"]);
  assert.ok(rows.every(row => row.status !== "UNVERIFIED" || !("quote" in row)));
  assert.ok(!JSON.stringify(rows).includes("private transport detail"));
  let clock = T;
  const slow = await inspect((url, init) => {
    if (url.startsWith("https://api.binance.com/") && url.includes("bookTicker")) clock = T + 3001;
    return fixture(url, init);
  }, () => clock);
  assert.equal(slow[0].code, "STALE_QUOTE");
  assert.equal(slow[0].timing.requestDurationMs, 3001);
});

test("rejects oversized and malformed responses at the instrument stage", async () => {
  const rows = await inspect((url, init) => {
    if (url.startsWith("https://api.binance.com/")) {
      return new Response("x", { headers: { ...jsonHeaders, "content-length": "2097153" } });
    }
    if (url.startsWith("https://fapi.binance.com/")) {
      return new Response("not-decimal", { headers: jsonHeaders });
    }
    if (url.startsWith("https://api.bybit.com/")) {
      return new Response("<html>not the exchange API</html>", { headers: { "content-type": "text/html" } });
    }
    return fixture(url, init);
  });
  assert.equal(rows[0].code, "RESPONSE_TOO_LARGE");
  assert.equal(rows[1].code, "INVALID_RESPONSE");
  assert.equal(rows[1].stage, "INSTRUMENT");
  assert.equal(rows[2].code, "NON_JSON_RESPONSE");
});
