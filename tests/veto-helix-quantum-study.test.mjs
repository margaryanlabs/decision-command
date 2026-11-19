import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { closedBars, observations, runStudy } from "../scripts/veto-helix-quantum-study.mjs";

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
