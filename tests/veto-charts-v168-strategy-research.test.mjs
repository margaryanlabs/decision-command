import test from "node:test";
import assert from "node:assert/strict";
import { evaluateV168Strategy } from "../src/domain/veto-charts-v168-strategy-research.ts";

const DAY = 86_400_000;
const H4 = 14_400_000;
const START = Date.UTC(2025, 0, 1);

const bar = (openTime, close, volume=100) => ({
  openTime, open: close - 0.4, high: close + 1.3, low: close - 1.3, close, volume,
});
function fixture() {
  const daily = Array.from({length: 230}, (_, i) =>
    bar(START + i * DAY, 100 + i * 0.7, 800 + i));
  const fourHour = Array.from({length: 90}, (_, i) =>
    bar(START + 215 * DAY + i * H4, 240 + i * 0.10, 120));
  // The final bar is an exceptional CLOSED breakout, not a future tick.
  fourHour[89] = bar(fourHour[89].openTime, 258, 260);
  const asOf = START + 230 * DAY;
  return {
    symbol: "BTC",
    instrumentId: "BINANCE:SPOT:BTCUSDT",
    source: {
      instrumentId: "BINANCE:SPOT:BTCUSDT",
      observedAt: asOf,
      verifiedClosedBars: true,
    },
    asOf, daily, fourHour,
    costs: {
      equityUsd: 100_000, riskPct: 0.5,
      feeBpsPerSide: 10, slippageBpsPerSide: 5,
    },
  };
}

test("strict closed-bar breakout produces only a research candidate and costed preview", () => {
  const x = fixture();
  const r = evaluateV168Strategy(x, "CONFIRMED_BREAKOUT");
  assert.equal(r.status, "RESEARCH_CANDIDATE");
  assert.equal(r.reason, "CANDIDATE_FOR_RESEARCH_ONLY");
  assert.equal(r.regime, "UPTREND");
  assert.ok(r.evidenceId.includes("BINANCE:SPOT:BTCUSDT"));
  assert.ok(r.sizing.estimatedNotionalUsd <= 25_000);
  assert.ok(r.sizing.modeledStopLossUsd <= 500.001);
  assert.equal(r.sizing.modeledRoundTripCostBps, 30);
  assert.equal(r.sizing.gapAndExecutionRiskExcluded, true);
  assert.equal(r.independentEdgeValidated, false);
  assert.equal(r.authorizesPaperOrder, false);
  assert.equal(r.authorizesLiveOrder, false);
  assert.equal(r.modeledPnlUsd, null);
  assert.deepEqual(evaluateV168Strategy(x, "CONFIRMED_BREAKOUT"), r);
});

test("a quiet last bar gives NO_TRADE, not a fabricated opportunity", () => {
  const x = fixture();
  x.fourHour[89] = bar(x.fourHour[89].openTime, 248.8, 100);
  const r = evaluateV168Strategy(x, "CONFIRMED_BREAKOUT");
  assert.equal(r.status, "NO_TRADE");
  assert.equal(r.evidenceId, null);
  assert.equal(r.sizing, null);
});

test("adaptive trend requires a fresh closed-bar EMA recovery", () => {
  const x = fixture();
  x.fourHour[88] = bar(x.fourHour[88].openTime, 242, 120);
  x.fourHour[89] = bar(x.fourHour[89].openTime, 254, 150);
  const r = evaluateV168Strategy(x, "ADAPTIVE_TREND");
  assert.equal(r.status, "RESEARCH_CANDIDATE");
  assert.ok(r.invalidationReference < r.observationClose);
});

test("wrong market source fails closed instead of borrowing a valid BTC tape", () => {
  const x = fixture();
  x.source.instrumentId = "BINANCE:SPOT:ETHUSDT";
  const r = evaluateV168Strategy(x, "CONFIRMED_BREAKOUT");
  assert.equal(r.status, "WITHHELD");
  assert.equal(r.reason, "INVALID_SOURCE_RECEIPT");
});

test("future, incomplete, and gapped bars do not create signal authority", () => {
  const future = fixture();
  future.fourHour[89] = {...future.fourHour[89], openTime: future.asOf};
  assert.equal(evaluateV168Strategy(future, "CONFIRMED_BREAKOUT").status, "WITHHELD");
  const gap = fixture();
  gap.fourHour[72] = {...gap.fourHour[72], openTime: gap.fourHour[72].openTime + H4};
  assert.equal(evaluateV168Strategy(gap, "CONFIRMED_BREAKOUT").reason, "INVALID_OR_GAPPED_CANDLES");
  const insufficient = fixture();
  insufficient.daily = insufficient.daily.slice(-199);
  assert.equal(evaluateV168Strategy(insufficient, "CONFIRMED_BREAKOUT").reason, "INCOMPLETE_HISTORY");
});

test("stale data, old source receipt and an unverified source block candidate", () => {
  const stale = fixture();
  stale.asOf += H4 + 180_000;
  stale.source.observedAt = stale.asOf;
  assert.equal(evaluateV168Strategy(stale, "CONFIRMED_BREAKOUT").reason, "UNCLOSED_OR_STALE_BARS");
  const oldReceipt = fixture();
  oldReceipt.source.observedAt = oldReceipt.asOf - H4;
  assert.equal(evaluateV168Strategy(oldReceipt, "CONFIRMED_BREAKOUT").reason, "UNCLOSED_OR_STALE_BARS");
  const unverified = fixture();
  unverified.source.verifiedClosedBars = false;
  assert.equal(evaluateV168Strategy(unverified, "CONFIRMED_BREAKOUT").reason, "INVALID_SOURCE_RECEIPT");
});

test("out-of-range risk inputs refuse a sizing preview, never emit a fake PnL", () => {
  const x = fixture();
  x.costs.riskPct = 20;
  const r = evaluateV168Strategy(x, "CONFIRMED_BREAKOUT");
  assert.equal(r.status, "RESEARCH_CANDIDATE");
  assert.equal(r.sizing, null);
  assert.equal(r.modeledPnlUsd, null);
});

test("new venues are not silently mapped onto an unrelated instrument", () => {
  const x = fixture();
  x.instrumentId = "BINANCE:SPOT:SOLUSDT";
  const r = evaluateV168Strategy(x, "CONFIRMED_BREAKOUT");
  assert.equal(r.reason, "UNSUPPORTED_INSTRUMENT");
  assert.equal(r.status, "WITHHELD");
});

test("negative or malformed OHLCV cannot pass source integrity", () => {
  const x = fixture();
  x.fourHour[89].volume = -1;
  assert.equal(evaluateV168Strategy(x, "CONFIRMED_BREAKOUT").reason, "INVALID_OR_GAPPED_CANDLES");
});

test("sparse arrays are rejected instead of silently skipped by every()",()=>{
  const x=fixture();
  delete x.fourHour[14];
  assert.equal(evaluateV168Strategy(x,"CONFIRMED_BREAKOUT").reason,
    "INVALID_OR_GAPPED_CANDLES");
});
