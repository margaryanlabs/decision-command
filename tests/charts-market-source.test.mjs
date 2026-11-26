import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fetchCandles } from "../src/data/market/market-intelligence.ts";

// Keep the fixture inside the real 40-bar request window. A hardcoded
// 2027 timestamp made prior source tests accidentally rely on future bars.
const sampleOpenTime = Math.floor(Date.now() / 14_400_000) * 14_400_000 - 14_400_000;
const sample = {
  t: sampleOpenTime,
  T: sampleOpenTime + 14_400_000 - 1,
  s: "BTC", i: "4h",
  o: "78000.25", h: "78200", l: "77900", c: "78045.5",
  v: "123.45", n: 812,
};
const okResponse = (body) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });

test("Hyperliquid candle source rejects malformed 200 OK payloads before analysis", async () => {
  const original = globalThis.fetch;
  try {
    for (const payload of [
      { error: "exchange maintenance" },
      null,
      "invalid",
      [null],
      [{ ...sample, o: "Infinity" }],
      [{ ...sample, c: "" }],
      [{ ...sample, h: "77500" }],
      [{ ...sample, l: "79000" }],
      [{ ...sample, v: "-1" }],
      [{ ...sample, v: "" }],
      [{ ...sample, v: "   " }],
      [{ ...sample, v: null }],
      [{ ...sample, v: [] }],
      [{ ...sample, n: "unknown" }],
      [{ ...sample, T: sample.t }],
      Array.from({ length: 45 }, () => sample),
    ]) {
      globalThis.fetch = async () => okResponse(payload);
      await assert.rejects(() => fetchCandles("BTC", "4h", 40),
        /INVALID_CANDLE_SOURCE/, "invalid source must not look like a valid market snapshot");
    }
  } finally {
    globalThis.fetch = original;
  }
});

test("Hyperliquid source rejects HTTP failure and recovers on a verified response", async () => {
  const original = globalThis.fetch;
  const calls = [];
  let state = "unavailable";
  try {
    globalThis.fetch = async (url, options) => {
      const req = JSON.parse(options.body);
      calls.push({ url, method: options.method, req, signal: options.signal });
      if (state === "unavailable")
        return new Response("temporarily unavailable", { status: 503 });
      return okResponse([sample]);
    };
    await assert.rejects(() => fetchCandles("BTC", "4h", 40), /503/);
    state = "healthy";
    const recovered = await fetchCandles("BTC", "4h", 40);
    assert.equal(recovered.length, 1);
    assert.deepEqual(recovered[0], {
      openTime: sample.t, closeTime: sample.T, open: 78000.25,
      high: 78200, low: 77900, close: 78045.5, volume: 123.45,
      trades: 812,
    });
    assert.equal(calls.length, 2);
    assert.equal(calls[0].url, "https://api.hyperliquid.xyz/info");
    assert.equal(calls[1].method, "POST");
    assert.equal(calls[1].req.type, "candleSnapshot");
    assert.equal(calls[1].req.req.coin, "BTC");
    assert.equal(calls[1].req.req.interval, "4h");
    assert.ok(calls[1].req.req.endTime > calls[1].req.req.startTime);
  } finally {
    globalThis.fetch = original;
  }
});

test("Hyperliquid candle source rejects unsupported timeframe and preserves abort cancellation", async () => {
  const original = globalThis.fetch;
  try {
    let requests=0;
    globalThis.fetch=async()=>{requests++;throw new Error("Unsupported interval reached network");};
    for(const interval of ["6h","1s","1w","1M","constructor","__proto__"]){
      await assert.rejects(() => fetchCandles("BTC",interval,40), /UNSUPPORTED_CANDLE_REQUEST/);
    }
    assert.equal(requests,0);
    await assert.rejects(() => fetchCandles("BTC", "4h", 501),
      /UNSUPPORTED_CANDLE_REQUEST/);
    globalThis.fetch = async (_url, options) => {
      if (options.signal?.aborted) throw new DOMException("Aborted", "AbortError");
      return okResponse([sample]);
    };
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(() =>
      fetchCandles("BTC", "4h", 40, controller.signal),
      (error) => error.name === "AbortError");
  } finally {
    globalThis.fetch = original;
  }
});

test("Hyperliquid source keeps a genuine zero-volume string without fabricating missing volume", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => okResponse([{ ...sample, v: "0" }]);
    const candles = await fetchCandles("BTC", "4h", 40);
    assert.equal(candles.length, 1);
    assert.equal(candles[0].volume, 0);
  } finally {
    globalThis.fetch = original;
  }
});

test("Hyperliquid candle source rejects wrong-asset and wrong-interval responses atomically", async () => {
  const original = globalThis.fetch;
  try {
    for (const payload of [
      [{ ...sample, s: "ETH" }],
      [{ ...sample, i: "1h" }],
      [{ ...sample, s: undefined }],
      [{ ...sample, i: undefined }],
      [sample, { ...sample, s: "SOL" }],
      [sample, { ...sample, i: "15m" }],
    ]) {
      globalThis.fetch = async () => okResponse(payload);
      await assert.rejects(() => fetchCandles("BTC", "4h", 40),
        /INVALID_CANDLE_SOURCE/,
        "a successful HTTP response cannot prove candles for a different market or interval");
    }
    // A subsequent valid exchange response must still recover normally.
    globalThis.fetch = async () => okResponse([sample]);
    const recovered = await fetchCandles("BTC", "4h", 40);
    assert.equal(recovered.length, 1);
    assert.equal(recovered[0].close, 78045.5);
  } finally {
    globalThis.fetch = original;
  }
});

test("Hyperliquid candle source rejects forged interval duration and fractional timestamps", async () => {
  const original = globalThis.fetch;
  try {
    for (const payload of [
      [{ ...sample, T: sample.t + 3_600_000 - 1 }], // 1h body claiming 4h
      [{ ...sample, T: sample.T + 1 }], // exclusive rather than documented inclusive end
      [{ ...sample, t: sample.t + 0.5, T: sample.T + 0.5 }],
      [sample, { ...sample, T: sample.t + 3_600_000 - 1 }],
    ]) {
      globalThis.fetch = async () => okResponse(payload);
      await assert.rejects(() => fetchCandles("BTC", "4h", 40),
        /INVALID_CANDLE_SOURCE/,
        "a mismatched candle span must invalidate the entire snapshot");
    }
    globalThis.fetch = async () => okResponse([sample]);
    const valid = await fetchCandles("BTC", "4h", 40);
    assert.equal(valid[0].closeTime - valid[0].openTime, 14_400_000 - 1);
  } finally {
    globalThis.fetch = original;
  }
});


test("Hyperliquid source rejects future, out-of-window, unaligned and unordered candles", async () => {
  const original = globalThis.fetch;
  const span = 14_400_000;
  try {
    for (const payload of [
      [{ ...sample, t: sample.t + 4 * span, T: sample.T + 4 * span }],
      [{ ...sample, t: sample.t - 42 * span, T: sample.T - 42 * span }],
      [{ ...sample, t: sample.t + 1_000, T: sample.T + 1_000 }],
      [sample, { ...sample }],
      [sample, { ...sample, t: sample.t - span, T: sample.T - span }],
    ]) {
      globalThis.fetch = async () => okResponse(payload);
      await assert.rejects(() => fetchCandles("BTC", "4h", 40),
        /INVALID_CANDLE_SOURCE/,
        "a response must stay within the requested ordered exchange timeline");
    }
    // An exchange can legitimately include the current *open* candle. The
    // source parser retains it; the closed-bar analysis must later exclude it.
    const currentOpen = { ...sample, t: sample.t + span, T: sample.T + span };
    globalThis.fetch = async () => okResponse([sample, currentOpen]);
    const recovered = await fetchCandles("BTC", "4h", 40);
    assert.equal(recovered.length, 2);
    assert.equal(recovered[1].openTime, currentOpen.t);
  } finally {
    globalThis.fetch = original;
  }
});


test("market candle source remains importable by native Node without Vite alias resolution", () => {
  const source = readFileSync(new URL("../src/data/market/market-intelligence.ts", import.meta.url), "utf8");
  assert.match(source, /from "\.\.\/\.\.\/domain\/veto-market-catalog\.ts"/);
  assert.doesNotMatch(source, /from ["']@\/domain\/veto-market-catalog/);
});

test("Hyperliquid newly supported native fixed intervals retain exact OHLCV and reject mislabeled span",async()=>{
  const original=globalThis.fetch;
  try{
    for(const [interval,span] of [["1m",60000],["3m",180000],["30m",1800000],["2h",7200000],["8h",28800000],["12h",43200000]]){
      const t=Math.floor(Date.now()/span)*span-span;
      const row={...sample,t,T:t+span-1,i:interval};
      globalThis.fetch=async(_url,options)=>{
        const request=JSON.parse(options.body);
        assert.equal(request.req.interval,interval);
        assert.equal(request.req.coin,"BTC");
        return okResponse([row]);
      };
      const bars=await fetchCandles("BTC",interval,40);
      assert.equal(bars.length,1);
      assert.equal(bars[0].closeTime-bars[0].openTime+1,span);
      assert.equal(bars[0].close,Number(row.c));
      globalThis.fetch=async()=>okResponse([{...row,T:row.T+1}]);
      await assert.rejects(()=>fetchCandles("BTC",interval,40),/INVALID_CANDLE_SOURCE/);
    }
  }finally{globalThis.fetch=original;}
});
