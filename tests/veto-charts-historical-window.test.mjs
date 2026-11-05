import test from "node:test";
import assert from "node:assert/strict";
import { fetchHistoricalOutcomeWindow } from "../src/lib/chart-historical-candles.server.ts";

const step = 300_000;
const t0 = 1_800_000_000_000;
const first = {
  openTime: t0,
  closeTime: t0 + step - 1,
  open: 100, high: 102, low: 99, close: 101, volume: 20,
};
const capture = {
  symbol: "BTC", interval: "5m", method: "veto-market-memory/1.0",
  source: "Hyperliquid/candleSnapshot",
  observedCloseMs: first.closeTime,
  issuedAtMs: first.closeTime + 1000,
  observedPrice: 101, horizonBars: 12,
  sourceBars: [first], hypotheses: [],
};
const rows = () => Array.from({ length: 13 }, (_, i) => ({
  t: t0 + i * step,
  T: t0 + (i + 1) * step - 1,
  o: String(i === 0 ? 100 : 101),
  h: "102", l: "99", c: "101", v: String(i === 0 ? 20 : 30), n: 5,
}));
const afterHorizon = capture.observedCloseMs + 12 * step + 50 * 86_400_000;
const provider = (payload, requestLog = []) => async (url, options) => {
  requestLog.push({ url, body: JSON.parse(options.body) });
  return { ok: true, json: async () => payload };
};

test("fetches the original 13 bars even 50 days after issuance", async () => {
  const log = [];
  const result = await fetchHistoricalOutcomeWindow(capture, afterHorizon, provider(rows(), log));
  assert.equal(result.status, "OK");
  assert.equal(result.futureBars.length, 12);
  assert.equal(log.length, 1);
  assert.equal(log[0].url, "https://api.hyperliquid.xyz/info");
  assert.equal(log[0].body.req.startTime, first.openTime);
  assert.equal(log[0].body.req.endTime, first.closeTime + 12 * step + 1);
  assert.equal(log[0].body.req.coin, "BTC");
});
test("horizon must elapse before fetching outcomes", async () => {
  const log = [];
  const result = await fetchHistoricalOutcomeWindow(capture,
    capture.observedCloseMs + 4 * step, provider(rows(), log));
  assert.equal(result.status, "SOURCE_UNAVAILABLE");
  assert.equal(log.length, 0);
});
test("missing closed bar is never converted into a scored outcome", async () => {
  const missing = rows();
  missing.splice(6, 1);
  const result = await fetchHistoricalOutcomeWindow(capture, afterHorizon, provider(missing));
  assert.equal(result.status, "SOURCE_REVISION_OR_WINDOW_GAP");
});
test("changed issuer candle invalidates the historical check", async () => {
  const revised = rows();
  revised[0] = {...revised[0], c: "100.5"};
  const result = await fetchHistoricalOutcomeWindow(capture, afterHorizon, provider(revised));
  assert.equal(result.status, "SOURCE_REVISION_OR_WINDOW_GAP");
});
test("duplicate, contradictory, foreign and malformed bars fail closed", async () => {
  const duplicate = rows();
  duplicate.push({...duplicate[6]});
  assert.equal((await fetchHistoricalOutcomeWindow(capture, afterHorizon,
    provider(duplicate))).status, "SOURCE_UNAVAILABLE");
  const malformed = rows();
  malformed[3] = {...malformed[3], h: "0"};
  assert.equal((await fetchHistoricalOutcomeWindow(capture, afterHorizon,
    provider(malformed))).status, "SOURCE_UNAVAILABLE");
  const foreign = rows();
  foreign[9] = {...foreign[9], T: foreign[9].T + 20 * step};
  assert.equal((await fetchHistoricalOutcomeWindow(capture, afterHorizon,
    provider(foreign))).status, "SOURCE_UNAVAILABLE");
});
test("exchange errors or non-array responses never fabricate future candles", async () => {
  const fail = async () => ({ ok: false, json: async () => rows() });
  assert.equal((await fetchHistoricalOutcomeWindow(capture, afterHorizon, fail)).status,
    "SOURCE_UNAVAILABLE");
  assert.equal((await fetchHistoricalOutcomeWindow(capture, afterHorizon,
    provider({message:"unavailable"}))).status, "SOURCE_UNAVAILABLE");
});
