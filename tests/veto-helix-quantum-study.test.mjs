import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { closedBars, observations, runStudy } from "../scripts/veto-helix-quantum-study.mjs";
import { longFundingDebitBps, normalizeFunding } from "../scripts/veto-helix-quantum-binance-study.mjs";

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
const raw = fixture("charts-hyperliquid-btc-4h.json");
const cutoff = fixture("charts-hyperliquid-request.json").req.endTime;

test("Quantum study drops the partial bar and rejects gaps, duplicate timestamps and invalid OHLC", () => {
  assert.equal(raw.length, 241);
  assert.equal(closedBars(raw, cutoff).length, 240);
  assert.throws(() => closedBars(raw.filter((_, index) => index !== 54), cutoff), /chronology/);
  assert.throws(() => closedBars([raw[0], ...raw], cutoff), /chronology/);
  assert.throws(() => closedBars([{ ...raw[0], h: "1" }, ...raw.slice(1)], cutoff), /OHLCV/);
});

test("Signals see prior closes only and simulated observations cannot overlap or cross windows", () => {
  const bars = closedBars(raw, cutoff);
  const callbacks = [];
  const trades = observations(bars, 10, 80, (close, prior) => {
    callbacks.push({ close, prior });
    return true;
  });
  assert.deepEqual(callbacks[0].prior, bars.slice(10, 30).map((bar) => bar.close));
  assert.equal(callbacks[0].close, bars[30].close);
  assert.equal(trades[0].entry, bars[31].time);
  assert.ok(trades.at(-1).exit < bars[80].time);
  trades.slice(1).forEach((trade, index) => assert.ok(trade.signal > trades[index].exit));
});

test("Recorded diagnostic retains null in empty windows and applies the preregistered cost stresses", () => {
  const study = runStudy(raw, cutoff);
  assert.equal(study.classification, "EXPERIMENTAL_OHLC_DIAGNOSTIC");
  assert.equal(study.windows[1].rules.reversion.grossMeanBps, null);
  assert.deepEqual(study.windows[2].rules.closeBreakout, {
    observations: 3,
    grossMeanBps: -199.05,
    afterAssumedCosts: [{ roundTripBps: 20, meanBps: -219.05 }, { roundTripBps: 50, meanBps: -249.05 }],
  });
});

test("Binance diagnostic matches published funding slots and rejects missing or duplicate settlements", () => {
  const start = Date.parse("2025-01-01T00:00:00Z");
  const eightHours = 28_800_000;
  const end = start + 2 * eightHours;
  const first = { symbol: "ETHUSDT", fundingTime: start + 15, markPrice: "105", fundingRate: "0.0001" };
  const second = { ...first, fundingTime: start + eightHours };
  assert.equal(normalizeFunding([first, second], "ETHUSDT", start, end)[0].time, start);
  assert.throws(() => normalizeFunding([first], "ETHUSDT", start, end), /Missing funding/);
  assert.throws(() => normalizeFunding([first, first], "ETHUSDT", start, end), /Invalid funding/);
  assert.throws(() => normalizeFunding([first, { ...second, fundingRate: "" }], "ETHUSDT", start, end), /Invalid funding/);
});

test("Positive funding debits a long using mark notional and negative funding credits it", () => {
  const trade = { entry: 10, exit: 30, entryPrice: 100 };
  const funding = [
    { time: 10, rate: 0.01, mark: 500 },
    { time: 20, rate: 0.001, mark: 200 },
    { time: 30, rate: -0.001, mark: 50 },
    { time: 31, rate: 0.01, mark: 500 },
  ];
  assert.equal(longFundingDebitBps(trade, funding), 15);
});
