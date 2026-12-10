import {takeArchiveRequest} from "../src/domain/veto-archive-request-scope.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { buildChartReplayWindow, freezeChartReplayCandles } from "../src/domain/auto-chart-replay.ts";
import { analyzeAutoChart, MIN_AUTO_CHART_READY_BARS } from "../src/domain/auto-chart-analysis.ts";
import { guardReplayRecordedHistory, isRecordedChartHistoryQuestion, isHistoricalAskSeedCurrent } from "../src/domain/chart-replay-history-guard.ts";

const SPAN = 3_600_000;
const BASE = 1_780_000_000_000;

function bars(length = 160) {
  return Array.from({ length }, (_, i) => {
    const mid = 100 + i * .23 + Math.sin(i * .42) * 4;
    return {
      openTime: BASE + i * SPAN,
      closeTime: BASE + (i + 1) * SPAN - 1,
      open: mid - .5, high: mid + 1.4, low: mid - 1.5,
      close: mid + .4, volume: 250 + i, trades: 30,
    };
  });
}

test("Time Machine controls never navigate into a prefix too short for chart analysis", () => {
  const experience = readFileSync(
    new URL("../src/components/charts/veto-charts-experience.tsx", import.meta.url), "utf8");
  assert.equal(MIN_AUTO_CHART_READY_BARS, 60,
    "the first analyzable point follows 60 observed closed candles");
  const early = analyzeAutoChart(bars(MIN_AUTO_CHART_READY_BARS - 1), "1h",
    BASE + (MIN_AUTO_CHART_READY_BARS - 1) * SPAN);
  const firstReady = analyzeAutoChart(bars(MIN_AUTO_CHART_READY_BARS), "1h",
    BASE + MIN_AUTO_CHART_READY_BARS * SPAN);
  assert.equal(early.status, "INSUFFICIENT");
  assert.equal(firstReady.status, "READY");

  assert.match(experience, /replayMin = MIN_AUTO_CHART_READY_BARS - 1/,
    "timeline floor must match the analyzer's actual readiness threshold");
  assert.match(experience, /if \(index < replayMin\) return;/,
    "explicit historical requests below the minimum must fail rather than jump to another date");
  assert.match(experience, /disabled=\{!replay \|\| replay\.index <= replayMin\}/,
    "back button must stop at the earliest analyzable candle");
  assert.match(experience, /index: Math\.max\(replayMin, old\.index - 1\)/,
    "back-button update must honor the floor even on a delayed interaction");
  assert.match(experience, /min=\{replayMin\}/,
    "scrubber must not expose unanalysable early history");
  assert.match(experience, /index: Math\.max\(replayMin, Math\.min\(old\.rows\.length - 1, index\)\)/,
    "scrub updates must clamp to the true frozen replay range");
});

test("replay cannot reveal a candle at its inclusive close-time boundary", () => {
  const source = bars(90);
  const boundary = source[65].closeTime;
  const beforeClosing = buildChartReplayWindow(source, 64, boundary);
  assert.equal(beforeClosing.candles.length, 65,
    "at candle T the preceding candle may be observed, not the still-forming one");
  assert.ok(beforeClosing.asOf <= boundary,
    "replay as-of time must never postdate the source observation receipt");
  assert.equal(beforeClosing.candles.at(-1).closeTime, source[64].closeTime);

  const singleTail = buildChartReplayWindow(source.slice(0, 66), 65, boundary);
  assert.equal(singleTail.cursor, 64,
    "a request targeting only one trailing unfinished bar falls back to the prior closed bar");
  assert.ok(singleTail.asOf <= boundary);
  assert.equal(singleTail.candles.at(-1).closeTime, source[64].closeTime);

  const live = buildChartReplayWindow(source, null, boundary);
  assert.equal(live.total, 65,
    "full observed replay history must not include the just-closing source candle");

  const afterClosing = buildChartReplayWindow(source, 65, boundary + 1);
  assert.equal(afterClosing.candles.length, 66,
    "the same candle becomes available one millisecond after its inclusive end");
  assert.equal(afterClosing.asOf, boundary + 1);
  assert.ok(afterClosing.asOf <= boundary + 1);
});

test("replay freezes candle values, not only the array", () => {
  const liveRows = bars(90);
  const frozen = freezeChartReplayCandles(liveRows);
  const fetchedAt = BASE + 90 * SPAN;
  const before = buildChartReplayWindow(frozen, 65, fetchedAt);
  const historicalPrice = before.candles[65].close;
  const historicalHigh = before.candles[65].high;

  assert.notStrictEqual(frozen, liveRows, "historical series needs its own array");
  assert.notStrictEqual(frozen[65], liveRows[65],
    "historical candles must not alias live provider/cache objects");
  liveRows[65].close += 50;
  liveRows[65].high += 50;
  liveRows.push({ ...liveRows.at(-1), openTime: fetchedAt,
    closeTime: fetchedAt + SPAN - 1 });

  const after = buildChartReplayWindow(frozen, 65, fetchedAt);
  assert.equal(after.candles[65].close, historicalPrice,
    "later source mutations cannot rewrite a replayed close");
  assert.equal(after.candles[65].high, historicalHigh,
    "later source mutations cannot rewrite a replayed high");
  assert.equal(after.candles.length, 66,
    "later provider bars cannot extend the frozen historical cursor");
  assert.equal(after.asOf, before.asOf);

  // Guard the real React entrypoint: a correct helper that is never called
  // would leave the production Time Machine vulnerable to shallow aliasing.
  const component = readFileSync(
    new URL("../src/components/charts/veto-charts-experience.tsx", import.meta.url), "utf8");
  assert.match(component, /rows:\s*old\?\.rows\s*\?\?\s*freezeChartReplayCandles\(rows\)/,
    "startReplay must capture detached candle values on first entry");
  assert.match(component, /fetchedAt:\s*old\?\.fetchedAt\s*\?\?\s*current\.fetchedAt/,
    "replay must keep the original receipt while live polling continues");
});

test("replay stops at a closed candle and never reads later observations", () => {
  const sample = bars();
  const replay = buildChartReplayWindow(sample, 95, BASE + 160 * SPAN + 1000);
  assert.equal(replay.candles.length, 96);
  assert.equal(replay.candles.at(-1).openTime, sample[95].openTime);
  assert.equal(replay.asOf, sample[95].closeTime + 1);
  assert.equal(replay.cursor, 95);
  const result = analyzeAutoChart(replay.candles, "1h", replay.asOf);
  assert.equal(result.status, "READY");
  assert.equal(result.rows.at(-1).closeTime, sample[95].closeTime);
  assert.ok(result.confirmedHighs.every((pivot) => pivot.index <= 92));
});

test("future mutation cannot change a historical replay", () => {
  const sample = bars();
  const first = buildChartReplayWindow(sample, 100, BASE + 160 * SPAN + 1000);
  const original = analyzeAutoChart(first.candles, "1h", first.asOf);
  const altered = sample.map((bar, i) => i > 100 ? { ...bar, close: bar.close * 1.2, high: bar.high * 1.3 } : bar);
  const changed = buildChartReplayWindow(altered, 100, BASE + 160 * SPAN + 1000);
  const next = analyzeAutoChart(changed.candles, "1h", changed.asOf);
  assert.deepEqual(next.supports, original.supports);
  assert.deepEqual(next.resistances, original.resistances);
  assert.deepEqual(next.fibonacci, original.fibonacci);
  assert.equal(next.direction, original.direction);
});

test("replay handles missing or malformed cursor without inventing candles", () => {
  assert.equal(buildChartReplayWindow(bars(), -10, BASE).candles.length, 0);
  assert.equal(buildChartReplayWindow(bars(), 5000, BASE).candles.length, 0);
  assert.equal(buildChartReplayWindow(bars(), -10, BASE + 160 * SPAN).candles.length, 0,
    "a negative historical cursor must not be silently clamped to the first candle");
  assert.equal(buildChartReplayWindow(bars(), 5000, BASE + 160 * SPAN).candles.length, 0,
    "a cursor beyond the observed snapshot must not be silently clamped to the latest candle");
  assert.equal(buildChartReplayWindow(bars(), Number.NaN, BASE).candles.length, 0);
  assert.equal(buildChartReplayWindow([], 30, BASE).candles.length, 0);
  assert.equal(buildChartReplayWindow(bars(), null, BASE).asOf, BASE);
});

test("unfinished newest exchange candle is excluded from historical replay", () => {
  const sample = bars();
  const lastClosedAt = sample[158].closeTime + 1;
  const result = buildChartReplayWindow(sample, 159, lastClosedAt);
  assert.equal(result.total, 159);
  assert.equal(result.candles.length, 159);
  assert.equal(result.candles.at(-1).closeTime, sample[158].closeTime);
  assert.equal(result.asOf, sample[158].closeTime + 1);
});
test("replay cannot clamp to a closed prefix if the requested cursor is not one trailing unfinished candle", () => {
  const sample = bars(8);
  const receipt = sample[5].closeTime + 1;
  const twoUnclosed = buildChartReplayWindow(sample, 6, receipt);
  assert.equal(twoUnclosed.cursor, -1);
  assert.deepEqual(twoUnclosed.candles, [],
    "two unclosed bars are not an unambiguous single-tail fallback");

  const oneUnclosed = buildChartReplayWindow(sample.slice(0, 7), 6, receipt);
  assert.equal(oneUnclosed.cursor, 5);
  assert.equal(oneUnclosed.candles.at(-1).closeTime, sample[5].closeTime);

  const duplicate = buildChartReplayWindow([...sample.slice(0, 6), { ...sample[5] }],
    6, receipt);
  assert.equal(duplicate.cursor, -1);
  assert.deepEqual(duplicate.candles, [],
    "a duplicate closed row must not impersonate an unfinished trailing candle");
});


test("malformed closed OHLCV invalidates replay instead of silently rewriting historical evidence", () => {
  const observed = bars(90);
  const fetchedAt = BASE + 90 * SPAN;
  const baseline = buildChartReplayWindow(observed, 65, fetchedAt);
  assert.equal(baseline.candles.length, 66);

  for (const [name, changes] of [
    ["NaN close", { close: Number.NaN }],
    ["infinite high", { high: Number.POSITIVE_INFINITY }],
    ["negative price", { open: -1 }],
    ["crossed OHLC", { low: observed[30].high + 1 }],
    ["negative volume", { volume: -100 }],
    ["invalid volume", { volume: Number.NaN }],
    ["fractional trades", { trades: 0.5 }],
    ["fractional open time", { openTime: observed[30].openTime + 0.5 }],
  ]) {
    const altered = observed.map((row, i) => i === 30 ? { ...row, ...changes } : row);
    const replay = buildChartReplayWindow(altered, 65, fetchedAt);
    assert.deepEqual(replay.candles, [], name + " must not enter a historical snapshot");
    assert.equal(replay.cursor, -1, name + " must not produce a valid replay cursor");
    assert.equal(replay.total, 0, name + " must fail the snapshot as a whole");
  }

  const zeroActivity = observed.map((row, i) =>
    i === 30 ? { ...row, volume: 0, trades: 0 } : row);
  assert.equal(buildChartReplayWindow(zeroActivity, 65, fetchedAt).candles.length, 66,
    "legitimate zero volume/trades must not be rejected");

  const forming = { ...observed.at(-1), openTime: fetchedAt,
    closeTime: fetchedAt + SPAN - 1, close: Number.NaN };
  assert.deepEqual(buildChartReplayWindow([...observed, forming], 65, fetchedAt), baseline,
    "an unfinished trailing candle must remain excluded, not enter the replay snapshot");
});

test("replay rejects mixed candle durations and overlapping observed history", () => {
  const observed = bars(90);
  const fetchedAt = BASE + 90 * SPAN;
  const baseline = buildChartReplayWindow(observed, 65, fetchedAt);
  assert.equal(baseline.candles.length, 66);

  // A half-hour-shifted 1h candle overlaps two genuine 1h observations.
  // Sorting must not disguise its overlap as a new historical index.
  const overlap = {
    ...observed[30], openTime: observed[30].openTime + SPAN / 2,
    closeTime: observed[30].closeTime + SPAN / 2,
  };
  for (const mutated of [
    [...observed.slice(0, 32), overlap, ...observed.slice(32)],
    [overlap, ...observed],
    [...observed, overlap],
  ]) {
    const replay = buildChartReplayWindow(mutated, 65, fetchedAt);
    assert.deepEqual(replay.candles, [],
      "overlapping closed bars cannot shift the historical cursor");
    assert.equal(replay.cursor, -1);
    assert.equal(replay.total, 0);
  }

  const wrongDuration = observed.map((row, index) => index === 30
    ? { ...row, closeTime: row.openTime + SPAN / 2 - 1 } : row);
  assert.deepEqual(buildChartReplayWindow(wrongDuration, 65, fetchedAt).candles, [],
    "a 30m bar cannot be treated as an observed 1h candle");
  assert.deepEqual(buildChartReplayWindow(wrongDuration, null, fetchedAt).candles, [],
    "the full observed window must enforce the same integrity contract");

  const legitimateGap = observed.filter((_, i) => i !== 30);
  assert.equal(buildChartReplayWindow(legitimateGap, 65, fetchedAt).candles.length, 66,
    "a genuine missing candle does not authorize inventing an observation");
});

test("conflicting duplicates cannot be hidden by replay normalization", () => {
  const sample = bars(90);
  const fetchedAt = BASE + 90 * SPAN;
  const index = 71;
  const disputed = { ...sample[index], close: sample[index].close + 10 };
  const identical = { ...sample[index] };
  const original = buildChartReplayWindow(sample, 70, fetchedAt);
  assert.equal(original.candles.length, 71);
  for (const source of [
    [...sample, disputed],
    [disputed, ...sample],
    [...sample.slice(0, 72), disputed, ...sample.slice(72)],
  ]) {
    const result = buildChartReplayWindow(source, null, fetchedAt);
    assert.deepEqual(result.candles, [],
      "one conflicting duplicate must invalidate the entire replay history");
    assert.equal(result.total, 0);
    assert.equal(result.cursor, -1);
    assert.equal(buildChartReplayWindow(source, 70, fetchedAt).candles.length, 0,
      "replay must not hide a later contested candle via cursor slicing");
  }
  const deduped = buildChartReplayWindow([...sample, identical], 70, fetchedAt);
  assert.deepEqual(deduped, original,
    "a genuinely identical duplicate is only one observed bar");
  const futureDispute = {
    ...disputed,
    openTime: fetchedAt + SPAN,
    closeTime: fetchedAt + 2 * SPAN - 1,
  };
  assert.deepEqual(buildChartReplayWindow([...sample, futureDispute], 70, fetchedAt),
    original, "unclosed future bar cannot rewrite the historical prefix");
  assert.equal(buildChartReplayWindow(sample, 70, Number.NaN).candles.length, 0,
    "invalid fetch timestamp must not produce retrospective evidence");
});

test("recorded-history archive is not historical replay evidence", () => {
  const baseline = {
    conclusion: "Previous rule answer",
    evidence: ["not relevant"],
    evidenceIds: ["current-object"],
    action: { type: "replay", time: BASE, contextKey: "old" },
    contextKey: "BTC:4h:replay:old",
    tool: "get_market_slice",
    snapshot: { symbol: "BTC", interval: "4h", asOf: BASE, status: "READY" },
    limitations: "old",
  };
  for (const [question, ru] of [
    ["Что VETO говорил раньше?", true],
    ["Что было вчера?", true],
    ["What did VETO record before?", false],
    ["Previous forecasts", false],
  ]) {
    assert.equal(isRecordedChartHistoryQuestion(question), true);
    const blocked = guardReplayRecordedHistory(question, true, ru, baseline);
    assert.ok(blocked, "replay must block a present-day archive lookup");
    assert.deepEqual(blocked.evidence, [], "future receipts must not be included");
    assert.deepEqual(blocked.evidenceIds, []);
    assert.equal(blocked.action, null);
    assert.deepEqual(blocked.snapshot, baseline.snapshot,
      "abstention must still identify the historical market/time slice");
    assert.match(blocked.limitations, ru ? /позже/iu : /later/iu);
  }
  assert.equal(guardReplayRecordedHistory("Where is BOS?", true, false, baseline), null,
    "ordinary historical chart evidence questions remain available");
  assert.equal(guardReplayRecordedHistory("What did VETO record before?", false, false, baseline), null,
    "the live workspace may still consult the server archive");
});

test("Ask VETO rejects future archive before network and hides stale live turns in Replay", () => {
  const source = readFileSync(new URL("../src/components/charts/veto-charts-context-panel.tsx", import.meta.url), "utf8");
  const guard = source.indexOf("const replayGuard = guardReplayRecordedHistory(");
  const fetch = source.indexOf('fetch("/api/charts-memory"');
  assert.ok(guard > 0 && fetch > guard,
    "historical guard must run before the authenticated archive fetch");
  assert.match(source, /if \(replayGuard\) \{[\s\S]*?return;\s*\}/,
    "guarded replay question must return before any server request");
  assert.match(source, /const visibleTurns = turns\.filter\(\(turn\) => [^\n]*turn\.answer\.contextKey === key[^\n]*turn\.archiveOwner===copilotOwnerKey/,
    "a late response from any other chart context must remain invisible in live and replay");
  assert.match(source, /visibleTurns\.map\(/,
    "Replay transcript must render the filtered answers, not the full live archive");
});


test("Time Capsule Ask seed belongs only to its exact historical candle prefix", () => {
  const seed = { nonce: 7, question: "Explain this historical structure", sliceKey: "BTC:4h:historical:101" };
  assert.equal(isHistoricalAskSeedCurrent(seed, true, seed.sliceKey), true);
  assert.equal(isHistoricalAskSeedCurrent(seed, true, "BTC:4h:historical:102"), false,
    "moving the replay cursor invalidates the previous question");
  assert.equal(isHistoricalAskSeedCurrent(seed, true, "ETH:4h:historical:101"), false,
    "switching assets cannot carry a question across markets");
  assert.equal(isHistoricalAskSeedCurrent(seed, false, seed.sliceKey), false,
    "the historical question must not survive the return to live mode");
  assert.equal(isHistoricalAskSeedCurrent(null, true, seed.sliceKey), false);
});

test("Ask draft clears before paint when Replay cursor changes and parent retires stale seed", () => {
  const panel = readFileSync(
    new URL("../src/components/charts/veto-charts-context-panel.tsx", import.meta.url), "utf8");
  const experience = readFileSync(
    new URL("../src/components/charts/veto-charts-experience.tsx", import.meta.url), "utf8");
  assert.match(panel, /const \{contextKey:key,sliceKey:activeSliceKey\} = chartContextKeys\(context\)/);
  assert.match(panel, /useLayoutEffect\(\(\) => \{[\s\S]*?isHistoricalAskSeedCurrent\(historicalAskSeed, context\.replaying, activeSliceKey\)/,
    "a stale historical draft must be invalidated before the next paint");
  assert.match(panel, /\}, \[historicalAskSeed, context\.replaying, activeSliceKey, copilotOwnerKey\]\);/,
    "cursor and owner changes must actually trigger the draft reconciliation");
  assert.match(experience, /isHistoricalAskSeedCurrent\(historicalAskSeed, context\.replaying, activeChartSliceKey\)/,
    "the owning component must retire stale seeds, not revive them when rewinding");
  assert.match(experience, /setHistoricalAskSeed\(null\);/,
    "stale parent state must be cleared");
});


test("actual replay composer effect rejects retired cursor and owner seeds", () => {
  const panel = readFileSync(new URL("../src/components/charts/veto-charts-context-panel.tsx", import.meta.url), "utf8");
  const prefix = "  useLayoutEffect(() => {\n    // A seeded historical question";
  const suffix = "  }, [historicalAskSeed, context.replaying, activeSliceKey, copilotOwnerKey]);";
  const start = panel.indexOf(prefix), end = panel.indexOf(suffix,start);
  assert.ok(start>=0 && end>start);
  const body = panel.slice(start + "  useLayoutEffect(() => {".length,end);
  // Execute the real effect body with minimal state/ref adapters; no React mount or network.
  const reconcile = new Function("historicalAskSeed","context","activeSliceKey","copilotOwnerKey",
    "composerOwnerRef","ignoredHistoricalSeedRef","historicalSeedApplied","setInput","isHistoricalAskSeedCurrent",body);
  const owner = {current:"A"}, ignored = {current:null}, applied = {current:null};
  let input = "";
  const setInput = update => {input=typeof update==="function"?update(input):update;};
  const run = (seed,slice,who="A",replaying=true) =>
    reconcile(seed,{replaying},slice,who,owner,ignored,applied,setInput,isHistoricalAskSeedCurrent);
  const a={nonce:1,question:"Historical A",sliceKey:"BTC:4h:101"};
  const b={nonce:2,question:"Historical B",sliceKey:"BTC:4h:101"};
  run(a,a.sliceKey); assert.equal(input,a.question);
  run(a,"BTC:4h:102"); assert.equal(input,"");
  run(a,a.sliceKey); assert.equal(input,"","retired seed must not revive before parent clears");
  run(b,b.sliceKey); assert.equal(input,b.question);
  run(b,b.sliceKey,"B"); assert.equal(input,"","owner transition clears old draft");
  run(b,b.sliceKey,"B"); assert.equal(input,"","same seed cannot cross owner boundary");
  const c={...b,nonce:3,question:"Fresh explicit question"};
  run(c,c.sliceKey,"B"); assert.equal(input,c.question);
  input="User edited question";
  run(null,c.sliceKey,"B"); assert.equal(input,"User edited question","same-slice retirement preserves explicit edits");
  run(null,"BTC:4h:102","B"); assert.equal(input,"","different cursor clears historical edit");
  run(c,c.sliceKey,"B",false); assert.equal(input,"");
  run(c,c.sliceKey,"B",true); assert.equal(input,"","rejected live seed cannot revive in Replay");
});

test("an in-flight server archive lookup is aborted when the chart context changes", () => {
  const source = readFileSync(
    new URL("../src/components/charts/veto-charts-context-panel.tsx", import.meta.url), "utf8");
  assert.match(source, /const pendingArchiveControllers = useRef<Set<AbortController>>\(new Set\(\)\)/);
  assert.match(source, /useLayoutEffect\(\(\) => \{[\s\S]*?return \(\) => \{[\s\S]*?pendingArchiveControllers\.current\.clear\(\)[\s\S]*?controller\.abort\(\)[\s\S]*?\};\s*\}, \[key,copilotOwnerKey,open,space,tab\]\)/,
    "outstanding receipts must be canceled on context changes before paint");
  assert.match(source, /const controller = new AbortController\(\);[\s\S]*?pendingArchiveControllers\.current\.add\(controller\)/);
  assert.match(source, /signal: controller\.signal/,
    "browser transport must actually receive the cancellation signal");
  assert.match(source, /const before = await Promise\.race\(\[client\.auth\.getUser\(\), canceled\]\);\s*if \(before\.error \|\| !before\.data\.user \|\| before\.data\.user\.id!==copilotOwnerKey \|\| controller\.signal\.aborted\) return;/,
    "a canceled or unverified owner lookup must not start a session lookup");
  assert.match(source, /const session = await Promise\.race\(\[client\.auth\.getSession\(\), canceled\]\);\s*if \(controller\.signal\.aborted \|\| session\.error \|\|\s*session\.data\.session\?\.user\.id !== before\.data\.user\.id\) return;/,
    "a canceled or mismatched session must not start a new server request");
  assert.match(source, /const raw: unknown = await Promise\.race\(\[response\.json\(\), canceled\]\);\s*const after = await Promise\.race\(\[client\.auth\.getUser\(\), canceled\]\);\s*if \(controller\.signal\.aborted \|\| after\.error \|\|\s*after\.data\.user\?\.id !== before\.data\.user\.id\) return;/,
    "a canceled response or changed owner must not be turned into matching market history");
  assert.match(source, /activeContextKeyRef\.current !== key \|\| !mayPublish\s*\? old\.filter\(\(entry\) => entry\.answer !== pending\)/,
    "a canceled lookup must retire its old loading row");
});


test("Ask VETO retires a timed-out archive when the market changes before its finally runs", () => {
  const source = readFileSync(
    new URL("../src/components/charts/veto-charts-context-panel.tsx", import.meta.url), "utf8");
  assert.match(source, /const activeContextKeyRef = useRef<string \| null>\(null\)/);
  assert.match(source, /activeContextKeyRef\.current = active\?key:null;[\s\S]*?activeContextKeyRef\.current = null;/,
    "mounted context key must be retired before pending replies settle");
  assert.match(source, /const visibleTurns = turns\.filter\(\(turn\) => [^\n]*turn\.answer\.contextKey === key[^\n]*turn\.archiveOwner===copilotOwnerKey/,
    "live and replay must not render old chart evidence");

  // Execute the exact real React state updater (not a paraphrased mock).
  const prefix = "        setTurns((old) => activeContextKeyRef.current !== key ||";
  const start = source.indexOf(prefix);
  assert.ok(start >= 0, "archive resolution must be keyed to the active chart");
  const end = source.indexOf("));", start);
  assert.ok(end > start, "archive resolution callback must be complete");
  const updater = source.slice(start, end + 3);
  const update = new Function(
    "setTurns", "activeContextKeyRef", "key", "mayPublish", "timedOut", "archiveReceived", "pending", "answer",
    updater,
  );
  const pending = { contextKey: "BTC:1h:old", conclusion: "Checking server receipts…" };
  const completed = { contextKey: "BTC:1h:old", conclusion: "Archive request timed out." };
  const retained = { contextKey: "ETH:1h:new", conclusion: "ETH snapshot" };
  const settle = (activeKey, timedOut, aborted, registered=true) => {
    let rows = [{ question: "BTC history", answer: pending },
      { question: "ETH evidence", answer: retained }];
    const controller = new AbortController();
    const registry = new Set(registered?[controller]:[]);
    if(aborted)controller.abort();
    const mayPublish = takeArchiveRequest(registry,controller,timedOut);
    update((fn) => { rows = fn(rows); }, { current: activeKey },
      "BTC:1h:old", mayPublish, timedOut, !timedOut, pending, completed);
    return rows;
  };
  assert.deepEqual(settle("ETH:1h:new", true, true), [
    { question: "ETH evidence", answer: retained },
  ], "a timeout followed by market navigation must retire the old loading row");
  assert.deepEqual(settle(null, true, true), [
    { question: "ETH evidence", answer: retained },
  ], "unmounted panels cannot publish a timed-out receipt");
  assert.deepEqual(settle("BTC:1h:old", false, true), [
    { question: "ETH evidence", answer: retained },
  ], "ordinary navigation abort must also retire the loading row");
  assert.deepEqual(settle("BTC:1h:old", true, true), [
    { question: "BTC history", answer: completed, phase:"UNAVAILABLE" },
    { question: "ETH evidence", answer: retained },
  ], "a real timeout with no chart change should show a clearly unverified answer");
  assert.deepEqual(settle("BTC:1h:old", true, true, false), [
    { question: "ETH evidence", answer: retained },
  ], "retired request cannot publish after owner change or A-B-A navigation");
  assert.deepEqual(settle("BTC:1h:old", false, false), [
    { question: "BTC history", answer: completed, phase:"RECEIVED" },
    { question: "ETH evidence", answer: retained },
  ], "successful matching-context resolution updates its own pending turn only");
});

test("server archive timeout releases loading state without treating a timeout as navigation", async () => {
  const source = readFileSync(
    new URL("../src/components/charts/veto-charts-context-panel.tsx", import.meta.url), "utf8");
  assert.match(source, /const deadline = window\.setTimeout\(\(\) => \{\s*timedOut = true;\s*controller\.abort\(\);\s*\}, 15_000\)/,
    "server history must have a bounded wait for both auth and network");
  assert.match(source, /Promise\.race\(\[\s*import\("@\/lib\/veto-charts-identity"\), canceled,\s*\]\)/,
    "stalled Charts identity import must not keep a pending answer forever");
  assert.match(source, /Promise\.race\(\[client\.auth\.getSession\(\), canceled\]\)/,
    "stalled authentication must not keep a pending answer forever");
  assert.match(source, /const before = await Promise\.race\(\[client\.auth\.getUser\(\), canceled\]\)/);
  assert.match(source, /const after = await Promise\.race\(\[client\.auth\.getUser\(\), canceled\]\)/,
    "both owner verification steps must share the deadline");
  assert.match(source, /Promise\.race\(\[fetch\("\/api\/charts-memory", \{[\s\S]*?signal: controller\.signal,[\s\S]*?\}\), canceled\]\)/,
    "stalled HTTP fetch must finish on deadline even if transport ignores abort");
  assert.match(source, /Promise\.race\(\[response\.json\(\), canceled\]\)/,
    "stalled JSON decoding must finish on deadline");
  assert.match(source, /window\.clearTimeout\(deadline\)/,
    "a successful or failed archive request must clean up its deadline timer");
  assert.match(source, /const mayPublish=takeArchiveRequest\(pendingArchiveControllers\.current,controller,timedOut\)/);
  assert.match(source, /activeContextKeyRef\.current !== key \|\| !mayPublish\s*\? old\.filter/,
    "navigation cancellation must retire stale rows; timeout must display a failure");
  assert.match(source, /"Archive request timed out\."/,
    "timeout must not be misrepresented as a verified archived observation");

  const controller = new AbortController();
  const neverSettles = new Promise(() => {});
  const canceled = new Promise((_, reject) => {
    controller.signal.addEventListener("abort", () =>
      reject(new Error("CHART_ARCHIVE_ABORTED")), { once: true });
  });
  const result = Promise.race([neverSettles, canceled]).then(
    () => "UNEXPECTED_SUCCESS",
    (error) => error.message,
  );
  controller.abort();
  assert.equal(await result, "CHART_ARCHIVE_ABORTED",
    "a never-settling operation must release when its deadline aborts");
});

test("replay canvas never displays live transport pending/error as historical status", () => {
  const source = readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx", import.meta.url), "utf8");
  assert.match(source, /waiting=\{!replay && current\.pending\}/,
    "historical chart must not show a live refresh spinner");
  assert.match(source, /sourceFailed=\{!replay && current\.failed\}/,
    "historical chart must not show a live fetch failure as replay failure");
  assert.match(source, /replaying=\{!!replay\}/,
    "the canvas still receives the historical mode explicitly");
});
