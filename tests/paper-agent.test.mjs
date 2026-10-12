import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluatePaperAgent, PAPER_AGENT_COOLDOWN_MS,
} from "../src/domain/paper-agent.ts";

const now = Date.parse("2026-10-12T12:00:00Z");
const ticks = (prices) => prices.map((price, i) => ({ price, at: now - (prices.length - i) * 1000 }));
const decide = (strategy, values, holding = false, overrides = {}) =>
  evaluatePaperAgent({ strategy, ticks: ticks(values), holding,
    entryPrice: holding ? 100 : null, lastFillAt: null, now,
    ...overrides });

test("no made-up results from missing, synthetic, unordered or stale price observations", () => {
  assert.equal(decide("MOMENTUM", [1, 2]).action, "WAIT");
  assert.equal(decide("BREAKOUT", Array(12).fill(0)).action, "WAIT");
  assert.equal(decide("MOMENTUM", Array(12).fill(100), false, {
    ticks: Array.from({length: 12}, (_, i) => ({price: 100, at: now - 100 + (i % 2)}))
  }).reason, "INVALID_OBSERVATION_SEQUENCE");
  assert.equal(decide("BREAKOUT", Array(12).fill(100), false, {
    ticks: ticks(Array(12).fill(100)).map(t => ({...t,at: t.at - 50_000}))
  }).reason, "STALE_MARKET_DATA");
});

test("momentum opens only with confirmed observed acceleration", () => {
  const up = Array.from({length: 14}, (_, i) => 100 + i * 0.15);
  const d = decide("MOMENTUM", up);
  assert.equal(d.action, "BUY");
  assert.equal(d.reason, "MOMENTUM_4_12_CONFIRMATION");
  assert.equal(decide("MOMENTUM", Array(14).fill(100)).action, "WAIT");
});

test("mean reversion and breakout are separate documented strategies", () => {
  const up = Array.from({length: 14}, (_, i) => 100 + i * 0.12);
  assert.equal(decide("BREAKOUT", up).action, "BUY");
  const bounce = [...Array(10).fill(100), 99.5, 99.4, 99.2, 99.3];
  assert.equal(decide("MEAN_REVERSION", bounce).action, "BUY");
});

test("open position exits at predefined paper stop/take-profit, no real orders", () => {
  const stop = [...Array(13).fill(100), 98];
  assert.equal(decide("MOMENTUM", stop, true).reason, "VIRTUAL_STOP_LOSS");
  const target = [...Array(13).fill(100), 102];
  assert.equal(decide("BREAKOUT", target, true).reason, "VIRTUAL_TAKE_PROFIT");
});

test("trade cooldown prevents impulsive repeated virtual orders", () => {
  const up = Array.from({length: 14}, (_, i) => 100 + i * 0.12);
  assert.equal(decide("BREAKOUT", up, false,
    { lastFillAt: now - PAPER_AGENT_COOLDOWN_MS + 1 }).reason, "TRADE_COOLDOWN");
});
