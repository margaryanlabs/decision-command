import assert from "node:assert/strict";
import test from "node:test";
import { advanceScenarioWatch, createScenarioWatch, isScenarioWatch } from "../src/domain/veto-charts-scenario-watch.ts";
const SPAN = 3_600_000, START = 1_780_000_000_000;
const level = (kind = "resistance") => ({
  kind, price: 100, touches: 3, firstTime: START - 10 * SPAN,
  lastTime: START - SPAN, source: "confirmed_pivots",
});
const make = (kind = "resistance", confirmations = 2) => {
  const watch = createScenarioWatch({
    id: "watch-test", symbol: "BTC", interval: "1h", level: level(kind),
    confirmationBars: confirmations, createdAt: START + 100, anchorCloseTime: START,
  });
  assert.ok(watch);
  return watch;
};
const bar = (number, close) => {
  const open = 100;
  return { openTime: START + (number - 1) * SPAN + 1,
    closeTime: START + number * SPAN, open,
    high: Math.max(open,close) + 2, low: Math.min(open,close) - 2,
    close, volume: 100, trades: 12 };
};

test("confirmation requires exactly two consecutive new closed candles after creation", () => {
  const watch = make();
  let next = advanceScenarioWatch(watch, [bar(1, 101)]);
  assert.equal(next.status, "WATCHING");
  assert.equal(next.consecutiveCloses, 1);
  next = advanceScenarioWatch(next, [bar(1,101),bar(2,104)]);
  assert.equal(next.status, "CONFIRMED");
  assert.equal(next.confirmedAt, START+2*SPAN);
  assert.deepEqual(next.confirmingBars,[START+SPAN,START+2*SPAN]);
});

test("before-created history and anchor candle can never trigger a watch", () => {
  const watch = make("resistance",1);
  assert.equal(advanceScenarioWatch(watch,[bar(-1,120),bar(0,130)]),watch);
  assert.equal(advanceScenarioWatch(watch,[bar(1,101)]).status,"CONFIRMED");
});

test("failed closes reset streak, including close exactly on boundary", () => {
  const watch = make();
  const result = advanceScenarioWatch(watch,[bar(1,101),bar(2,100),bar(3,102)]);
  assert.equal(result.status,"WATCHING");
  assert.equal(result.consecutiveCloses,1);
  assert.deepEqual(result.confirmingBars,[START+3*SPAN]);
});

test("support watches confirm below, not above, selected threshold", () => {
  const watch = make("support",2);
  const result = advanceScenarioWatch(watch,[bar(1,99),bar(2,98)]);
  assert.equal(result.status,"CONFIRMED");
});

test("missing candle interval becomes permanent data gap instead of false confirmation", () => {
  const watch = make();
  const result = advanceScenarioWatch(watch,[bar(1,102),bar(3,103)]);
  assert.equal(result.status,"DATA_GAP");
  assert.equal(result.confirmedAt,null);
  assert.deepEqual(result.confirmingBars,[]);
  assert.equal(advanceScenarioWatch(result,[bar(4,106)]),result);
});

test("historical replay may not backfill after a gap and trigger false proof", () => {
  const watch = make();
  const missing = advanceScenarioWatch(watch,[bar(3,109)]);
  assert.equal(missing.status,"DATA_GAP");
  assert.equal(advanceScenarioWatch(missing,[bar(1,105),bar(2,106),bar(3,109)]).status,"DATA_GAP");
});

test("confirmed records are monotonic and not retroactively cancelled", () => {
  const result=advanceScenarioWatch(make("resistance",1),[bar(1,102)]);
  assert.equal(result.status,"CONFIRMED");
  assert.equal(advanceScenarioWatch(result,[bar(2,90)]),result);
});

test("duplicate and out-of-order observations are safely ordered and counted once", () => {
  const result=advanceScenarioWatch(make(),[bar(2,106),bar(1,105),bar(1,105)]);
  assert.equal(result.status,"CONFIRMED");
  assert.equal(result.confirmingBars.length,2);
});

test("creation and storage validation reject invalid thresholds and forged records", () => {
  assert.equal(createScenarioWatch({
    id:"bad",symbol:"BTC",interval:"1h",level:{...level(),price:NaN},
    confirmationBars:2,createdAt:START+100,anchorCloseTime:START,
  }),null);
  const watch=make();
  assert.equal(isScenarioWatch(watch),true);
  assert.equal(isScenarioWatch({...watch,source:"REMOTE_SIGNED"}),false);
  assert.equal(isScenarioWatch({...watch,confirmingBars:[START-SPAN]}),false);
  assert.equal(isScenarioWatch({...watch,consecutiveCloses:-1}),false);
});
