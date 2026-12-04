import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  advanceWatchedMarket, canEvaluateWatchedMarket, newlyConfirmedWatches,
  pendingWatchedMarkets, resolveWatchSelectedLevel, resolveChartScenarioWatchPrefill, canEvaluateLocalChartWatch, projectWatchEvidence,
} from "../src/domain/veto-charts-watch-center.ts";
import { createScenarioWatch } from "../src/domain/veto-charts-scenario-watch.ts";

const HOUR = 3_600_000;
const START = 1_780_000_000_000;
function newWatch(id, symbol = "BTC", interval = "1h", kind = "resistance") {
  const anchor = START;
  const watch = createScenarioWatch({
    id, symbol, interval, confirmationBars: 2,
    level: { kind, price: 100, touches: 3, firstTime: START - 10 * HOUR,
      lastTime: START - HOUR, source: "confirmed_pivots" },
    createdAt: anchor + 200, anchorCloseTime: anchor,
  });
  assert.ok(watch);
  return watch;
}
function bar(n, price) {
  return { openTime: START + (n - 1) * HOUR + 1,
    closeTime: START + n * HOUR, open: 100,
    high: Math.max(100, price) + 2, low: Math.min(100, price) - 2,
    close: price, volume: 200, trades: 20 };
}
test("poll a unique remote market once even with multiple watches", () => {
  const watches = [newWatch("a", "BTC"), newWatch("b", "ETH"),
    newWatch("c", "ETH"), newWatch("d", "SOL")];
  assert.deepEqual(pendingWatchedMarkets(watches, "BTC", "1h"), [
    { symbol: "ETH", interval: "1h" },
    { symbol: "SOL", interval: "1h" },
  ]);
});
test("never advance watches on stale or missing source candles", () => {
  const watch = newWatch("a");
  const stale = [bar(1, 102), bar(2, 104)];
  assert.equal(canEvaluateWatchedMarket(stale, "1h", START + 4 * HOUR), false);
  assert.equal(canEvaluateWatchedMarket([], "1h", START + 2 * HOUR + 100), false);
  assert.equal(advanceWatchedMarket([watch], "BTC", "1h", stale, START + 4 * HOUR)[0], watch);
  assert.equal(advanceWatchedMarket([watch], "BTC", "1h", [], START + HOUR + 100)[0], watch);
});
test("live closed bars confirm only correct market and two future closes", () => {
  const btc = newWatch("btc");
  const eth = newWatch("eth", "ETH");
  const next = advanceWatchedMarket([btc, eth], "ETH", "1h",
    [bar(1, 102), bar(2, 104)], START + 2 * HOUR + 100);
  assert.equal(next[0], btc);
  assert.equal(next[1].status, "CONFIRMED");
  assert.equal(next[1].confirmedAt, START + 2 * HOUR);
  assert.deepEqual(newlyConfirmedWatches([btc, eth], next).map(x => x.id), ["eth"]);
  assert.deepEqual(newlyConfirmedWatches(next, next), []);
});
test("newly loaded confirmed record is not a new notification", () => {
  const watch = newWatch("a");
  const confirmed = advanceWatchedMarket([watch], "BTC", "1h",
    [bar(1, 102), bar(2, 104)], START + 2 * HOUR + 100);
  assert.deepEqual(newlyConfirmedWatches([], confirmed), []);
  assert.deepEqual(newlyConfirmedWatches(confirmed, confirmed), []);
});
test("a missing bar marks DATA_GAP, never a fake breakthrough", () => {
  const watch = newWatch("gap", "SOL");
  const next = advanceWatchedMarket([watch], "SOL", "1h",
    [bar(2, 110)], START + 2 * HOUR + 100);
  assert.equal(next[0].status, "DATA_GAP");
  assert.equal(next[0].confirmedAt, null);
  assert.deepEqual(newlyConfirmedWatches([watch], next), []);
});
test("a snapshot crossing candle close uses frozen request clock", () => {
  const watch = newWatch("a");
  // Last bar already closed at response time, but not when requested.
  const future = [bar(1, 102), bar(2, 104)];
  const requested = START + HOUR + 100;
  assert.equal(canEvaluateWatchedMarket(future, "1h", requested), false);
  assert.equal(advanceWatchedMarket([watch], "BTC", "1h", future, requested)[0], watch);
});

test("a DATA_GAP transition does not emit a confirmation notice", () => {
  const watch = newWatch("uncertain", "ETH");
  const gap = advanceWatchedMarket([watch], "ETH", "1h",
    [bar(2, 105)], START + 2 * HOUR + 100);
  assert.deepEqual(newlyConfirmedWatches([watch], gap), []);
});
test("chart shell actually wires in-app confirmation notices and scenario prefill", () => {
  const shell = readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx", import.meta.url), "utf8");
  const panel = readFileSync(new URL("../src/components/charts/veto-charts-context-panel.tsx", import.meta.url), "utf8");
  const watch = readFileSync(new URL("../src/components/charts/veto-charts-scenario-watch.tsx", import.meta.url), "utf8");
  const lab = readFileSync(new URL("../src/components/charts/veto-charts-scenario-lab.tsx", import.meta.url), "utf8");
  assert.match(shell, /onWatchEvents=\{receiveWatchEvents\}/);
  assert.match(shell, /data-v29-watch-notice/);
  assert.match(panel, /onWatchScenario=\{/);
  assert.match(panel, /watchPrefill=\{watchPrefill\}/);
  assert.match(watch, /watchEventsRef\.current\(confirmed\)/);
  assert.match(watch, /document\.visibilityState === "hidden"/);
  assert.match(watch, /canEvaluateWatchedMarket\(/);
  assert.match(lab, /data-v29-follow-scenario/);
});

test("Watch CTA lands on setup and an invalid boundary does not survive market changes", () => {
  const shell = readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx", import.meta.url), "utf8");
  const panel = readFileSync(new URL("../src/components/charts/veto-charts-context-panel.tsx", import.meta.url), "utf8");
  const watch = readFileSync(new URL("../src/components/charts/veto-charts-scenario-watch.tsx", import.meta.url), "utf8");
  assert.match(shell, /setWatchFocusNonce\(n => n \+ 1\)/);
  assert.match(shell, /watchFocusNonce=\{watchFocusNonce\}/);
  assert.match(panel, /setup\?\.scrollIntoView\(/);
  assert.match(watch, /setPrefillUnavailable\(false\);/);
  assert.match(watch, /setLevelKey\(" *"\);/);
  assert.match(watch, /document\.visibilityState === "hidden"/);
  assert.match(watch, /activeController\?\.abort\(\)/);
  assert.match(watch, /"PAUSED"/);
});

test("a Watch level must be explicitly selected; never choose the first available", () => {
  const levels = [
    { kind: "support", price: 96, touches: 2, firstTime: START - HOUR,
      lastTime: START, source: "confirmed_pivots" },
    { kind: "resistance", price: 106, touches: 3, firstTime: START - 2 * HOUR,
      lastTime: START, source: "confirmed_pivots" },
  ];
  assert.equal(resolveWatchSelectedLevel(levels, "", START), null);
  assert.equal(resolveWatchSelectedLevel(levels, "resistance:106", START), levels[1]);
  assert.equal(resolveWatchSelectedLevel(levels, "resistance:107", START), null);
  assert.equal(resolveWatchSelectedLevel(levels, "support:96", START), levels[0]);
});
test("corrected and ambiguous source levels fail closed instead of changing a saved threshold", () => {
  const selected = "support:95";
  const original = [{ kind: "support", price: 95, touches: 1,
    firstTime: START - HOUR, lastTime: START, source: "confirmed_pivots" }];
  const corrected = [{ ...original[0], price: 96 }];
  assert.equal(resolveWatchSelectedLevel(original, selected, START), original[0]);
  assert.equal(resolveWatchSelectedLevel(corrected, selected, START), null);
  assert.equal(resolveWatchSelectedLevel([...original, ...original], selected, START), null);
  assert.equal(resolveWatchSelectedLevel([{ kind: "support", price: NaN }], "support:NaN", START), null);
  assert.equal(resolveWatchSelectedLevel([{ kind: "support", price: -1 }], "support:-1", START), null);
});
test("Watch UI discloses stale selections and resumes promptly after visibility races", () => {
  const watch = readFileSync(new URL("../src/components/charts/veto-charts-scenario-watch.tsx", import.meta.url), "utf8");
  assert.match(watch, /resolveWatchSelectedLevel\(options, levelKey, result\.lastCloseTime\)/);
  // Preselected scenario levels must match exactly, never by price tolerance.
  assert.match(watch, /resolveWatchSelectedLevel\(\s*options, watchPrefill\.kind \+ ":" \+ watchPrefill\.price/);
  assert.doesNotMatch(watch, /Math\.abs\(level\.price - watchPrefill\.price\)/);
  assert.match(watch, /previous\.length >= LIMIT \? previous : \[watch, \.\.\.previous\]/);
  assert.doesNotMatch(watch, /options\[0\] \?\? null/);
  assert.match(watch, /Выбери проверенный уровень/);
  assert.match(watch, /rerunWhenFree = true/);
  assert.match(watch, /const tabIsHidden = \(\) => document\.visibilityState === "hidden"/);
  assert.match(watch, /if \(!stopped && rerunWhenFree && !tabIsHidden\(\)\)/);
  assert.match(watch, /activeController\?\.abort\(\)/);
});

test("Watch rejects future, forged and inconsistent pivot evidence", () => {
  const valid = {
    kind: "resistance", price: 104, touches: 2,
    firstTime: START - 2 * HOUR, lastTime: START - HOUR,
    source: "confirmed_pivots",
  };
  const pick = candidate =>
    resolveWatchSelectedLevel([candidate], "resistance:104", START);
  assert.equal(pick(valid), valid);
  assert.equal(pick({ ...valid, lastTime: START + HOUR }), null);
  assert.equal(pick({ ...valid, firstTime: START + HOUR }), null);
  assert.equal(pick({ ...valid, lastTime: START - 3 * HOUR }), null);
  assert.equal(pick({ ...valid, touches: 0 }), null);
  assert.equal(pick({ ...valid, source: "USER_DRAWING" }), null);
  assert.equal(pick({ ...valid, source: undefined }), null);
  assert.equal(resolveWatchSelectedLevel([valid], "resistance:104", null), null);
  assert.equal(resolveWatchSelectedLevel([valid], "resistance:104", START - 4 * HOUR), null);
});

test("active chart Watch refuses cached READY data that have gone stale", () => {
  const snapshot = {
    status: "READY", rows: [bar(1, 103), bar(2, 104)],
    lastCloseTime: START + 2 * HOUR,
  };
  assert.equal(canEvaluateLocalChartWatch(snapshot, "1h", START + 2 * HOUR + 100), true);
  assert.equal(canEvaluateLocalChartWatch(snapshot, "1h", START + 4 * HOUR), false);
  assert.equal(canEvaluateLocalChartWatch({ ...snapshot, status: "STALE" },
    "1h", START + 2 * HOUR + 100), false);
  assert.equal(canEvaluateLocalChartWatch({ ...snapshot, lastCloseTime: START + HOUR },
    "1h", START + 2 * HOUR + 100), false);
  assert.equal(canEvaluateLocalChartWatch({ ...snapshot, rows: [] },
    "1h", START + 2 * HOUR + 100), false);
});
test("local Watch waits for tab visibility and uses the verified source guard", () => {
  const source = readFileSync(new URL("../src/components/charts/veto-charts-scenario-watch.tsx", import.meta.url), "utf8");
  assert.match(source, /canEvaluateLocalChartWatch\(result, interval, Date\.now\(\)\)/);
  assert.match(source, /document\.visibilityState !== "visible"/);
  assert.match(source, /visibilityEpoch/);
  assert.match(source, /document\.addEventListener\("visibilitychange", onVisibility\)/);
});

test("Watch Center refuses a hidden future bar even when the last candle looks fresh", () => {
  const current = bar(2, 104);
  const earlier = bar(1, 102);
  const future = bar(3, 106);
  const observedAt = START + 2 * HOUR + 100;
  const watch = newWatch("future-in-middle");
  assert.equal(canEvaluateWatchedMarket([earlier, current], "1h", observedAt), true);
  for (const unsafe of [
    [future, earlier, current], // Future content is not necessarily the last entry.
    [current, earlier, current], // Non-monotonic/duplicated chronology.
    [{ ...earlier, closeTime: earlier.closeTime + 0.5 }, current],
  ]) {
    assert.equal(canEvaluateWatchedMarket(unsafe, "1h", observedAt), false);
    assert.equal(advanceWatchedMarket([watch], "BTC", "1h", unsafe, observedAt)[0], watch);
    assert.equal(canEvaluateLocalChartWatch({
      status: "READY", rows: unsafe, lastCloseTime: current.closeTime,
    }, "1h", observedAt), false);
  }
});

test("scenario-to-Watch handoff requires the same exact current candle slice", () => {
  const closeTime = START + 2 * HOUR;
  const pivot = { kind: "resistance", price: 104, touches: 3,
    firstTime: START, lastTime: START + HOUR, source: "confirmed_pivots" };
  const current = { status: "READY", lastCloseTime: closeTime,
    rows: [bar(1, 102), bar(2, 103)],
    supports: [], resistances: [pivot] };
  const scenario = {
    direction: "ABOVE", trigger: 104, state: "CONDITIONAL",
    source: "RECONSTRUCTED_CANDLE_SLICE",
    confirmation: "TWO_FUTURE_CONSECUTIVE_CLOSES",
    evidenceObjectId: "source-level-receipt",
    contextKey: "BTC:4h:one-exact-revision",
    createdAt: closeTime + 1,
  };
  const accept = (candidate = scenario, observed = current, replay = false) =>
    resolveChartScenarioWatchPrefill(candidate, observed,
      "BTC:4h:one-exact-revision", replay);
  assert.deepEqual(accept(), { kind: "resistance", price: 104 });
  assert.equal(accept({ ...scenario, contextKey: "other-source-revision" }), null);
  assert.equal(accept({ ...scenario, direction: "SIDEWAYS" }), null);
  assert.equal(accept({ ...scenario, source: "USER_TEXT" }), null);
  assert.equal(accept({ ...scenario, confirmation: "UNAVAILABLE" }), null);
  assert.equal(accept({ ...scenario, state: "ABSTAIN" }), null);
  assert.equal(accept({ ...scenario, evidenceObjectId: null }), null);
  assert.equal(accept({ ...scenario, createdAt: closeTime + HOUR }), null);
  assert.equal(accept({ ...scenario, createdAt: -1 }), null);
  assert.equal(accept({ ...scenario, trigger: 104.000001 }), null);
  assert.equal(accept(scenario, { ...current, status: "STALE" }), null);
  assert.equal(accept(scenario, { ...current, rows: [] }), null);
  assert.equal(accept(scenario, { ...current, lastCloseTime: START + HOUR }), null);
  assert.equal(accept(scenario, { ...current, resistances: [pivot, { ...pivot }] }), null);
  assert.equal(accept(scenario, current, true), null);
});

test("NOW and Scenario Lab both route through the same verified handoff gate", () => {
  const now = readFileSync(new URL("../src/domain/veto-charts-now.ts", import.meta.url), "utf8");
  const panel = readFileSync(new URL("../src/components/charts/veto-charts-context-panel.tsx", import.meta.url), "utf8");
  assert.match(now, /watchable: resolveChartScenarioWatchPrefill\(/);
  assert.equal((panel.match(/resolveChartScenarioWatchPrefill\(/g) ?? []).length, 2);
  assert.match(panel, /onWatchScenario=\{\(scenario\) => \{/);
  assert.match(panel, /if \(!verified\) return;/);
  const lab = readFileSync(new URL("../src/components/charts/veto-charts-scenario-lab.tsx", import.meta.url), "utf8");
  assert.match(lab, /resolveChartScenarioWatchPrefill\(/);
  assert.match(lab, /disabled=\{!watchTarget\}/);
  assert.match(lab, /data-watch-eligibility=\{watchTarget \? "VERIFIED" : "WITHHELD"\}/);
  assert.match(lab, /Watch unavailable: the exact verified level or candle-slice revision/);
  assert.doesNotMatch(panel, /kind: scenario\.direction === "ABOVE"/);
});

test("Watch evidence distinguishes recorded confirmation from current recheck without mutating archive",()=>{
 const watch=newWatch("audit");
 const rows=[bar(1,102),bar(2,104)],now=START+2*HOUR+100;
 const confirmed=advanceWatchedMarket([watch],"BTC","1h",rows,now)[0];
 const original=JSON.stringify(confirmed);
 const run=(bars=rows,clock=now,available=true,replay=false,symbol="BTC",interval="1h",w=confirmed)=>projectWatchEvidence(w,symbol,interval,{status:"READY",rows:bars,lastCloseTime:bars.at(-1)?.closeTime??null},clock,available,replay);
 assert.equal(run().state,"VERIFIED_CONDITION");
 assert.equal(run().recordedStatus,"CONFIRMED");
 assert.equal(run().recordedAt,confirmed.confirmedAt);
 assert.equal(run().authorizesTrade,false);
 assert.equal(run([bar(1,100),bar(2,104)]).state,"CHALLENGED");
 assert.equal(run([bar(2,104)]).state,"UNAVAILABLE");
 assert.equal(run([bar(1,102),{...bar(2,104),volume:-1}]).state,"UNAVAILABLE");
 assert.equal(run([bar(1,102),bar(1,102),bar(2,104)]).state,"UNAVAILABLE");
 assert.equal(run(rows,now+HOUR).state,"UNAVAILABLE");
 assert.equal(run(rows,now,false).state,"UNAVAILABLE");
 assert.equal(run(rows,now,true,true).state,"OUT_OF_SCOPE");
 assert.equal(run(rows,now,true,false,"ETH").state,"OUT_OF_SCOPE");
 assert.equal(run(rows,now,true,false,"BTC","4h").state,"OUT_OF_SCOPE");
 assert.equal(run(rows,now,true,false,"BTC","1h",watch).state,"WATCHING");
 assert.equal(run(rows,now,true,false,"BTC","1h",{...watch,status:"DATA_GAP"}).state,"DATA_GAP");
 assert.equal(JSON.stringify(confirmed),original);
 assert.deepEqual(newlyConfirmedWatches([confirmed],[confirmed]),[]);
});

test("Saved watch confirmation requires complete consecutive post-anchor evidence",async()=>{
 const {auditConfirmedScenarioWatch}=await import("../src/domain/veto-charts-scenario-watch.ts");
 const initial=newWatch("chronology");
 const rows=[bar(1,102),bar(2,104)],now=START+2*HOUR+100;
 const w=advanceWatchedMarket([initial],"BTC","1h",rows,now)[0];
 assert.equal(auditConfirmedScenarioWatch(w,rows),"STILL_MEETS_THRESHOLD");
 for(const patch of [{confirmingBars:[rows[1].closeTime,rows[1].closeTime]},{confirmingBars:[rows[1].closeTime,rows[0].closeTime]},{confirmingBars:[START,rows[1].closeTime]},{confirmedAt:rows[0].closeTime},{lastEvaluatedAt:rows[1].closeTime+HOUR},{consecutiveCloses:1},{threshold:NaN},{levelKind:"unknown"},{source:"REMOTE"}]){
  assert.equal(auditConfirmedScenarioWatch({...w,...patch},rows),"UNAVAILABLE");
 }
 const contradicted=[bar(1,99),bar(2,104)];
 assert.equal(auditConfirmedScenarioWatch(w,contradicted),"NO_LONGER_MEETS_THRESHOLD");
 assert.equal(auditConfirmedScenarioWatch(w,[contradicted[0]]),"UNAVAILABLE");
 assert.equal(auditConfirmedScenarioWatch(w,[contradicted[0],{...rows[1],volume:-1}]),"UNAVAILABLE");
});
