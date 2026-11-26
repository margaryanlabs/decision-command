import assert from "node:assert/strict";
import test from "node:test";
import {
  advanceScenarioWatch, createScenarioWatch, isScenarioWatch, isFreshScenarioWatchAnchor,
  auditConfirmedScenarioWatch,
} from "../src/domain/veto-charts-scenario-watch.ts";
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

test("a watch never counts a candle already closed before the user's creation time", () => {
  // An older saved watch may predate the new creation guard.
  // Advance must still refuse to reinterpret a pre-creation bar as evidence.
  const delayedWatch = {
    ...make("resistance", 1),
    createdAt: START + SPAN + 100,
  };
  assert.equal(createScenarioWatch({
    id: "freshness-rejected",
    symbol: "BTC",
    interval: "1h",
    level: level("resistance"),
    confirmationBars: 1,
    createdAt: delayedWatch.createdAt,
    anchorCloseTime: START,
  }), null);
  const old = advanceScenarioWatch(delayedWatch, [bar(1, 120)]);
  assert.equal(old.status, "WATCHING");
  assert.equal(old.confirmedAt, null);
  assert.equal(old.lastEvaluatedAt, START);
  // A later bar cannot bridge the unverified period back to stale anchor.
  const later = advanceScenarioWatch(old, [bar(1, 120), bar(2, 122)]);
  assert.equal(later.status, "DATA_GAP");
  assert.equal(later.confirmedAt, null);
});

test("stored watch validation rejects forged confirmations and inconsistent chronology", () => {
  const watch = make("resistance", 2);
  const confirmed = advanceScenarioWatch(watch, [bar(1, 102), bar(2, 104)]);
  const pending = advanceScenarioWatch(watch, [bar(1, 102)]);
  const gap = advanceScenarioWatch(watch, [bar(3, 104)]);
  assert.equal(isScenarioWatch(watch), true);
  assert.equal(isScenarioWatch(pending), true);
  assert.equal(isScenarioWatch(confirmed), true);
  assert.equal(isScenarioWatch(gap), true);
  assert.equal(isScenarioWatch({ ...watch, status: "CONFIRMED" }), false);
  assert.equal(isScenarioWatch({ ...watch, confirmedAt: START + SPAN }), false);
  assert.equal(isScenarioWatch({ ...confirmed, confirmedAt: null }), false);
  assert.equal(isScenarioWatch({ ...confirmed, confirmingBars: [] }), false);
  assert.equal(isScenarioWatch({ ...confirmed, confirmedAt: START + SPAN }), false);
  assert.equal(isScenarioWatch({ ...pending, consecutiveCloses: 0 }), false);
  assert.equal(isScenarioWatch({ ...gap, consecutiveCloses: 1 }), false);
  assert.equal(isScenarioWatch({ ...watch, createdAt: START - 1 }), false);
  assert.equal(isScenarioWatch({
    ...confirmed,
    confirmingBars: [confirmed.confirmingBars[1], confirmed.confirmingBars[0]],
  }), false);
});

test("watch creation requires a latest-close anchor that predates no already-due candle", () => {
  assert.equal(isFreshScenarioWatchAnchor("1h", START, START + 100), true);
  assert.equal(isFreshScenarioWatchAnchor("1h", START, START + SPAN - 1), true);
  assert.equal(isFreshScenarioWatchAnchor("1h", START, START + SPAN), false);
  assert.equal(isFreshScenarioWatchAnchor("1h", START, START + SPAN + 1), false);
  assert.equal(isFreshScenarioWatchAnchor("1h", START, START - 1), false);
  assert.equal(isFreshScenarioWatchAnchor("1h", NaN, START), false);
  assert.equal(isFreshScenarioWatchAnchor("1h", START, Infinity), false);
  assert.equal(isFreshScenarioWatchAnchor("1h", START + 0.5, START + 100), false);
  assert.equal(isFreshScenarioWatchAnchor("1h", START, START + 100.5), false);
});

test("local watch archive rejects foreign fields, unsafe clocks and off-grid evidence", () => {
  const base = make("resistance", 2);
  const pending = advanceScenarioWatch(base, [bar(1, 102)]);
  assert.equal(isScenarioWatch(base), true);
  assert.equal(isScenarioWatch(pending), true);
  for (const corrupt of [
    { ...base, id: "x".repeat(251) },
    { ...base, createdAt: START + 0.25 },
    { ...base, createdAt: START + SPAN },
    { ...base, lastEvaluatedAt: START + 1000 },
    { ...base, metadata: { source: "SERVER" } },
    { ...pending, confirmingBars: [START + SPAN - 1] },
    { ...pending, lastEvaluatedAt: START + 2 * SPAN },
  ]) assert.equal(isScenarioWatch(corrupt), false);
  assert.equal(createScenarioWatch({
    id: "x".repeat(251), symbol: "BTC", interval: "1h",
    level: level(), confirmationBars: 2,
    createdAt: START + 100, anchorCloseTime: START,
  }), null);
});

test("future confirming candles must have a full provider bar duration", () => {
  const watch = make("resistance", 1);
  const original = bar(1, 102);
  const shortened = { ...original, openTime: original.closeTime - 60_000 };
  const fractional = { ...original, trades: 1.5 };
  assert.equal(advanceScenarioWatch(watch, [original]).status, "CONFIRMED");
  for (const invalid of [shortened, fractional]) {
    const result = advanceScenarioWatch(watch, [invalid]);
    assert.equal(result.status, "DATA_GAP");
    assert.equal(result.confirmedAt, null);
  }
  const confirmed = advanceScenarioWatch(watch, [original]);
  assert.equal(auditConfirmedScenarioWatch(confirmed, [shortened]), "UNAVAILABLE");
});

test("Watch creation domain refuses unverified, future and malformed pivot provenance", () => {
  const original = level();
  const create = proposed => createScenarioWatch({
    id: "provenance", symbol: "BTC", interval: "1h",
    level: proposed, confirmationBars: 2,
    createdAt: START + 100, anchorCloseTime: START,
  });
  assert.ok(create(original), "A verified historical pivot remains usable");
  for (const forged of [
    { ...original, source: "user_drawing" },
    { ...original, source: undefined },
    { ...original, touches: 0 },
    { ...original, touches: 1.5 },
    { ...original, firstTime: START + SPAN },
    { ...original, firstTime: -100 },
    { ...original, lastTime: START + SPAN },
    { ...original, lastTime: original.firstTime - SPAN },
    { ...original, lastTime: Number.NaN },
  ]) {
    assert.equal(create(forged), null,
      "No source-forged, future-confirmed or malformed Watch may enter the archive");
  }
});

test("validated exchange spot and perp symbols survive Watch persistence", () => {
  for (const coin of ["BTC", "DOGE", "HYPE", "@107", "PURR/USDC"]) {
    const watch = createScenarioWatch({
      id: "multi-market-" + coin, symbol: coin,
      interval: "1h", level: level(), confirmationBars: 2,
      createdAt: START + 100, anchorCloseTime: START,
    });
    assert.ok(watch, "Listed market IDs use the same causal Watch guard");
    assert.equal(watch.symbol, coin);
    assert.equal(isScenarioWatch(watch), true);
  }
  for (const symbol of ["BTC/USDT", "../foo", "<script>", "BAD TOKEN", "@xyz"]) {
    const watch = createScenarioWatch({
      id: "unsafe", symbol, interval: "1h",
      level: level(), confirmationBars: 2,
      createdAt: START + 100, anchorCloseTime: START,
    });
    assert.equal(watch, null, "Unsafe IDs must not enter Watch archive");
  }
});


test("full Watch snapshot rechecks the first close before confirming a second",async()=>{
 const {advanceScenarioWatchFromSnapshot}=await import("../src/domain/veto-charts-scenario-watch.ts");
 const pending=advanceScenarioWatch(make(),[bar(1,102)]);
 const advance=bars=>advanceScenarioWatchFromSnapshot(pending,bars);
 assert.equal(advance([bar(1,102),bar(2,103)]).status,"CONFIRMED");
 const corrected=advance([bar(1,99),bar(2,103)]);
 assert.equal(corrected.status,"WATCHING");
 assert.equal(corrected.consecutiveCloses,1);
 assert.deepEqual(corrected.confirmingBars,[START+2*SPAN]);
 assert.equal(advance([bar(1,100)]).consecutiveCloses,0);
 assert.equal(advance([bar(2,103)]).status,"DATA_GAP");
 assert.equal(advance([bar(1,102),bar(1,99),bar(2,103)]).status,"DATA_GAP");
 assert.equal(advance([]),pending);
 assert.equal(advance([bar(1,102),bar(1,102),bar(2,103)]).status,"CONFIRMED");
 assert.equal(advanceScenarioWatchFromSnapshot(corrected,[bar(2,103),bar(3,104)]).status,"CONFIRMED");
});
