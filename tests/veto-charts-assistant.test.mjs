import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { analyzeAutoChart } from "../src/domain/auto-chart-analysis.ts";
import { analyzeChartStructure } from "../src/domain/veto-charts-structure.ts";
import { buildChartIntelligence } from "../src/domain/chart-intelligence.ts";
import { answerChartQuestion, classifyChartQuestion, nearestConfirmedLevel } from "../src/domain/veto-charts-assistant.ts";
import { askChartEvidence, pinChartLevel, selectedLevelQuestion, pinnedLevelScope, reviewPinnedChartLevel, capturePinnedEvidence, comparePinnedEvidence } from "../src/domain/chart-analyst-tools.ts";

const base = {
  status: "READY", latestPrice: 100, lastCloseTime: 1_780_000_000_000,
  rows: [{ openTime: 1_779_996_400_000, closeTime: 1_780_000_000_000, open: 99, high: 101, low: 97, close: 100, volume: 10 }],
  supports: [{ kind: "support", price: 92, touches: 2, firstTime: 1_779_900_000_000, lastTime: 1_779_990_000_000, source: "confirmed_pivots" }],
  resistances: [{ kind: "resistance", price: 111, touches: 3, firstTime: 1_779_900_000_000, lastTime: 1_779_990_000_000, source: "confirmed_pivots" }],
  direction: "UP", rsi14: 58, atr14: 2.5,
};

test("routes Russian and English questions to grounded intents", () => {
  assert.equal(classifyChartQuestion("Почему поддержка здесь?"), "support");
  assert.equal(classifyChartQuestion("Покажи сопротивление"), "resistance");
  assert.equal(classifyChartQuestion("Что если пробой?"), "scenario");
  assert.equal(classifyChartQuestion("Что отменит сценарий?"), "risk");
  assert.equal(classifyChartQuestion("Что может опровергнуть анализ?"), "risk");
  assert.equal(classifyChartQuestion("Что отменит идею?"), "risk");
  assert.equal(classifyChartQuestion("show fibonacci"), "fibonacci");
  assert.equal(classifyChartQuestion("replay history"), "history");
  assert.equal(classifyChartQuestion("trend EMA"), "structure");
  assert.equal(classifyChartQuestion("Что изменилось?"), "delta");
  assert.equal(classifyChartQuestion("What changed?"), "delta");
  assert.equal(classifyChartQuestion("Следи за уровнем"), "watch");
  assert.equal(classifyChartQuestion("monitor resistance"), "watch");
});
test("support and resistance answer references observed levels and produces action", () => {
  const result = answerChartQuestion("Где ближайшая поддержка?", base, "BTC", "4h", true);
  assert.equal(result.action, "highlight_support");
  assert.match(result.title, /92/);
  assert.equal(result.evidence.symbol, "BTC");
  const other = answerChartQuestion("resistance", base, "BTC", "4h", false);
  assert.equal(other.action, "highlight_resistance");
  assert.match(other.title, /111/);
  assert.ok(other.lines.some(v => v.includes("3")));
});
test("decision delta can be opened from an evidence question", () => {
  const answer=answerChartQuestion("Что изменилось?",base,"BTC","4h",true);
  assert.equal(answer.action,"show_delta");
  assert.equal(answer.intent,"delta");
  assert.equal(answer.evidence.status,"READY");
});

test("watch action opens setup but cannot execute an order or create a watch", () => {
  const answer=answerChartQuestion("Следи за уровнем",base,"BTC","4h",true);
  assert.equal(answer.action,"show_watch");
  assert.ok(answer.lines.some(text=>/нажатия/.test(text)));
});

test("rejects stale snapshot instead of claiming live confidence", () => {
  const stale = answerChartQuestion("Buy now? Show support", { ...base, status: "STALE" }, "ETH", "1h", true);
  assert.equal(stale.action, null);
  assert.equal(stale.evidence.status, "STALE");
  assert.ok(stale.lines.some(v => /устарел|устаревш/i.test(v)));
});
test("never manufactures probability or position sizing", () => {
  for (const q of ["сценарии", "риски", "trend", "прибыль 90%"]) {
    const answer = answerChartQuestion(q, base, "BTC", "4h", true);
    assert.ok(answer.lines.every(line => !/\b(90%|99%|100%)\b/.test(line)), q);
    assert.equal(answer.evidence.closedAt, base.lastCloseTime);
  }
});
test("missing side produces abstention", () => {
  const missing = { ...base, supports: [], resistances: [] };
  assert.equal(nearestConfirmedLevel(missing, "support"), null);
  const answer = answerChartQuestion("поддержка", missing, "SOL", "5m", true);
  assert.equal(answer.action, null);
  assert.match(answer.title, /не подтверждён/);
});

const hour = 3_600_000;
const start = Date.UTC(2026, 11, 3, 12);
const bar = (index, close) => ({
  openTime: start + index * hour, closeTime: start + (index + 1) * hour - 1,
  open: close, close, high: close + 2, low: close - 2, volume: 10, trades: 1,
});
function levelFixture(kind, first, second) {
  const origin = bar(0, 100);
  const asOf = origin.closeTime + 1;
  const levelKind = kind === "support_zone" ? "support" : "resistance";
  const level = {
    kind: levelKind, price: 100, touches: 2, firstTime: origin.closeTime - hour,
    lastTime: origin.closeTime, source: "confirmed_pivots",
  };
  const selected = {
    id: "picked", kind, price: 100, state: "ACTIVE", symbol: "BTC", interval: "1h",
    source: "Hyperliquid/candleSnapshot", asOf, confirmedAt: origin.closeTime,
    anchors: [{ time: origin.closeTime, confirmedAt: origin.closeTime }], legacyRef: levelKind + ":100",
  };
  const anchor = {
    asOf, symbol: "BTC", interval: "1h", replaying: false, selectedObjectId: "picked",
    result: { status: "READY", rows: [origin], lastCloseTime: origin.closeTime,
      supports: levelKind === "support" ? [level] : [], resistances: levelKind === "resistance" ? [level] : [] },
    objects: [selected],
  };
  const latest = bar(2, second);
  const current = {
    ...anchor, asOf: latest.closeTime + 1, objects: [], selectedObjectId: null,
    result: { ...anchor.result, rows: [origin, bar(1, first), latest], lastCloseTime: latest.closeTime },
  };
  return { anchor, current, pinned: pinChartLevel(anchor) };
}

test("Ask VETO retains the pinned level after resistance or support disappears from the chart", () => {
  const { anchor, current, pinned } = levelFixture("resistance_zone", 102, 103);
  const q = selectedLevelQuestion(false);
  assert.ok(pinned);
  assert.deepEqual(askChartEvidence(q, anchor, false, pinned).evidenceIds, ["picked"]);
  assert.match(askChartEvidence(q, anchor, false, pinned).conclusion, /still awaiting/);
  const answer = askChartEvidence(q, current, false, pinned);
  assert.equal(answer.conclusion, "Two consecutive closes beyond the pinned level.");
  assert.deepEqual(answer.evidence, [
    "Pinned threshold · > 100",
    "Pinned at candle close · 2026-12-03T13:00:00.000Z",
    "2026-12-03T14:00:00.000Z · 102",
    "2026-12-03T15:00:00.000Z · 103",
  ]);
  assert.deepEqual(answer.evidenceIds, []);
  assert.equal(answer.action, null);

  const support = levelFixture("support_zone", 99, 97);
  support.current.result.rows.push(bar(3, 107));
  const ru = askChartEvidence(selectedLevelQuestion(true), support.current, true, support.pinned);
  assert.equal(ru.conclusion, "Два закрытия подряд за закреплённым уровнем.");
  assert.match(ru.evidence[0], /< 100/);
  assert.match(ru.evidence[3], /15:00:00.000Z · 97/);
  assert.ok(ru.evidence.every(line => !line.includes("107")));
});

test("Ask VETO separates the first qualifying close from equality at the threshold", () => {
  const q = "Did price break this level?";
  const yes = levelFixture("resistance_zone", 102, 103);
  const first = levelFixture("resistance_zone", 100, 103);
  const equality = levelFixture("resistance_zone", 102, 100);
  const answer = askChartEvidence(q, yes.current, false, yes.pinned);
  const earlier = askChartEvidence(q, first.current, false, first.pinned);
  assert.match(earlier.conclusion, /^One close/);
  assert.match(askChartEvidence(q, equality.current, false, equality.pinned).conclusion, /still awaiting/);
  assert.notEqual(earlier.contextKey, answer.contextKey);
});

test("Ask VETO withholds a pinned verdict for revised anchors, gaps, or the wrong market or focus", () => {
  const q = "Проверь пробой уровня";
  const { anchor, current: c, pinned } = levelFixture("support_zone", 99, 98);
  const [origin, first, last] = c.result.rows;
  const level = anchor.objects[0];
  assert.equal(pinChartLevel({ ...anchor, replaying: true }), null);
  assert.equal(pinChartLevel({ ...anchor, objects: [{ ...level, source: "Binance/klines" }] }), null);
  for (const variant of [
    { ...c, symbol: "ETH" },
    { ...c, selectedObjectId: "another" },
    { ...c, replaying: true },
    { ...c, result: { ...c.result, status: "STALE" } },
    { ...c, result: { ...c.result, rows: [origin, last, bar(3, 95)] } },
    { ...c, result: { ...c.result, rows: [origin, first, bar(1, 96), last] } },
    { ...c, result: { ...c.result, rows: [bar(0, 101), first, last] } },
  ]) {
    const answer = askChartEvidence(q, variant, true, pinned);
    assert.deepEqual(answer.evidence, variant.result.status === "STALE" ? ["STALE"] : []);
    assert.deepEqual(answer.evidenceIds, []);
    assert.equal(answer.action, null);
    assert.doesNotMatch(answer.conclusion, /закрытия подряд за закреплённым/);
  }
});

test("captured Hyperliquid bars reproduce a resistance break after the chart drops the pinned zone", () => {
  const capture = JSON.parse(readFileSync(new URL("./fixtures/charts-hyperliquid-btc-4h.json", import.meta.url)));
  const rows = capture.map(candle => ({
    openTime: candle.t, closeTime: candle.T, open: +candle.o, high: +candle.h,
    low: +candle.l, close: +candle.c, volume: +candle.v, trades: candle.n,
  }));
  const symbol = "BTC";
  const interval = "4h";
  const snapshot = index => {
    const asOf = rows[index].closeTime + 1;
    const result = analyzeAutoChart(rows, interval, asOf);
    const structure = analyzeChartStructure(result);
    const objects = buildChartIntelligence(result, structure, symbol, interval, asOf);
    return { asOf, symbol, interval, result, structure, objects, replaying: false, selectedObjectId: null };
  };
  const anchor = snapshot(63);
  // Wilder ATR admits both confirmed pivots into this resistance cluster.
  // Its frozen center is 85461, not the old single-pivot threshold 85277.
  const level = anchor.objects.find(object => object.kind === "resistance_zone" && object.price === 85461);
  assert.ok(level);
  assert.deepEqual(level.anchors.map(p=>p.price),[85277,85645]);
  const pinned = pinChartLevel({ ...anchor, selectedObjectId: level.id });
  assert.ok(pinned);
  assert.equal(pinned.watch.threshold,85461);
  const first = snapshot(64);
  assert.ok(!first.objects.some(object => object.id === level.id));
  assert.equal(reviewPinnedChartLevel(first,pinned,first.asOf).state,"WAITING");
  const second = snapshot(65);
  assert.equal(reviewPinnedChartLevel(second,pinned,second.asOf).state,"ONE_CLOSE");
  assert.match(askChartEvidence(selectedLevelQuestion(false),second,false,pinned).conclusion,/^One close/);
  const current = snapshot(66);
  assert.ok(!current.objects.some(object => object.id === level.id));
  const answer = askChartEvidence(selectedLevelQuestion(false), current, false, pinned);
  assert.equal(reviewPinnedChartLevel(current,pinned,current.asOf).state,"CONFIRMED");
  assert.equal(answer.conclusion, "Two consecutive closes beyond the pinned level.");
  assert.deepEqual(answer.evidence.slice(2), [
    new Date(rows[65].closeTime + 1).toISOString() + " · 86504",
    new Date(rows[66].closeTime + 1).toISOString() + " · 86057",
  ]);
});

test("Pinned observations and their local answers are retired at account or chart identity changes",()=>{
 const {anchor,current,pinned}=levelFixture("resistance_zone",102,103);
 const key=pinnedLevelScope(anchor,"owner-a");
 assert.equal(pinnedLevelScope(current,"owner-a"),key);
 for(const [context,owner] of [[current,"owner-b"],[current,"guest"],[{...current,symbol:"ETH"},"owner-a"],[{...current,interval:"4h"},"owner-a"],[{...current,replaying:true},"owner-a"]])assert.notEqual(pinnedLevelScope(context,owner),key);
 for(const patch of [{status:"CONFIRMED"},{confirmationBars:1},{lastEvaluatedAt:current.result.lastCloseTime},{consecutiveCloses:1}]){
  const answer=askChartEvidence(selectedLevelQuestion(false),current,false,{...pinned,watch:{...pinned.watch,...patch}});
  assert.deepEqual(answer.evidence,[]);assert.equal(answer.action,null);
 }
 const panel=readFileSync(new URL("../src/components/charts/veto-charts-context-panel.tsx",import.meta.url),"utf8");
 assert.ok(panel.includes("pinSession?.scope===pinScope?pinSession.level:null"));
 assert.ok(panel.includes("turn.pinScope===undefined||turn.pinScope===pinScope"));
 assert.ok(panel.includes('answer:baseline,pinScope,fusionOwner:copilotOwnerKey'));
 assert.ok(panel.indexOf("if(isSelectedLevelBreakoutQuestion(q))")<panel.indexOf("if(isFusionQuestion(q))"));
});

test("Session Observer reconstructs original pin and never reports stale snapshots as current",()=>{
 const {anchor,current,pinned}=levelFixture("resistance_zone",102,103);
 const first={...current,asOf:current.asOf-hour,result:{...current.result,lastCloseTime:current.result.lastCloseTime-hour,rows:current.result.rows.slice(0,2)}};
 const q=selectedLevelQuestion(false);
 assert.equal(reviewPinnedChartLevel(anchor,pinned,anchor.asOf).state,"WAITING");
 assert.equal(reviewPinnedChartLevel(first,pinned,first.asOf).state,"ONE_CLOSE");
 const confirmed=reviewPinnedChartLevel(current,pinned,current.asOf);
 assert.equal(confirmed.state,"CONFIRMED");
 assert.equal(confirmed.confirmedAt,current.result.lastCloseTime);
 assert.deepEqual(confirmed.confirmingBars,current.result.rows.slice(1).map(r=>r.closeTime));
 assert.equal(confirmed.persisted,false);
 assert.equal(confirmed.authorizesTrade,false);
 assert.equal(pinned.watch.status,"WATCHING");
 assert.equal(reviewPinnedChartLevel(current,pinned,current.result.lastCloseTime+hour-1).state,"CONFIRMED");
 const stale=reviewPinnedChartLevel(current,pinned,current.result.lastCloseTime+hour);
 assert.equal(stale.state,"STALE");assert.equal(stale.confirmedAt,null);assert.deepEqual(stale.confirmingBars,[]);
 assert.match(askChartEvidence(q,current,false,pinned,current.result.lastCloseTime+hour).conclusion,/stale/);
 assert.equal(reviewPinnedChartLevel({...current,replaying:true},pinned,current.asOf).state,"UNAVAILABLE");
 assert.equal(reviewPinnedChartLevel({...current,result:{...current.result,rows:[bar(0,101),...current.result.rows.slice(1)]}},pinned,current.asOf).state,"UNAVAILABLE");
 assert.equal(reviewPinnedChartLevel({...current,result:{...current.result,rows:[current.result.rows[0],current.result.rows[2]]}},pinned,current.asOf).state,"UNAVAILABLE");
 assert.equal(reviewPinnedChartLevel(current,pinned,NaN).state,"STALE");
 const panel=readFileSync(new URL("../src/components/charts/veto-charts-context-panel.tsx",import.meta.url),"utf8");
 assert.ok(panel.includes("reviewPinnedChartLevel(context,pinnedLevel,reviewClock)"));
 assert.ok(panel.includes("askChartEvidence(q, context, ru, level, Date.now())"));
 assert.ok(panel.includes("if(!canEvaluateLocalChartWatch(context.result,context.interval,Date.now()))return;"));
});

test("Pinned evidence comparison separates extension, changed condition, revisions and lost data",()=>{
 const {anchor,current,pinned}=levelFixture("resistance_zone",102,103);
 const first={...current,asOf:current.asOf-hour,result:{...current.result,lastCloseTime:current.result.lastCloseTime-hour,rows:current.result.rows.slice(0,2)}};
 const capture=c=>capturePinnedEvidence(c,pinned,c.asOf,"owner-a");
 const initial=capture(anchor),one=capture(first),two=capture(current);
 assert.ok(initial&&one&&two);
 assert.equal(initial.bars.length,1);assert.equal(one.bars.length,2);assert.equal(two.bars.length,3);
 assert.equal(comparePinnedEvidence(null,initial),"FIRST_CHECK");
 assert.equal(comparePinnedEvidence(initial,initial),"UNCHANGED");
 assert.equal(comparePinnedEvidence(initial,one),"STATE_CHANGED");
 assert.equal(comparePinnedEvidence(one,two),"STATE_CHANGED");
 assert.equal(comparePinnedEvidence(two,one),"CLOCK_REGRESSION");
 assert.equal(comparePinnedEvidence(two,null),"UNAVAILABLE");
 assert.equal(comparePinnedEvidence(two,two,true),"RECOVERED");
 assert.equal(comparePinnedEvidence(two,capturePinnedEvidence(current,pinned,current.asOf,"owner-b")),"DIFFERENT_HYPOTHESIS");
 const revised={...current,result:{...current.result,rows:current.result.rows.map((r,i)=>i===1?{...r,volume:r.volume+1}:r)}};
 assert.equal(comparePinnedEvidence(two,capture(revised)),"REVISED");
 const changed={...current,result:{...current.result,rows:[current.result.rows[0],bar(1,99),bar(2,103)]}};
 assert.equal(comparePinnedEvidence(two,capture(changed)),"REVISED");
 const later={...current,asOf:current.asOf+hour,result:{...current.result,lastCloseTime:current.result.lastCloseTime+hour,rows:[...current.result.rows,bar(3,101)]}};
 assert.equal(comparePinnedEvidence(two,capture(later)),"UNCHANGED");
 const wait={...first,result:{...first.result,rows:[first.result.rows[0],bar(1,99)]}};
 assert.equal(comparePinnedEvidence(initial,capture(wait)),"EXTENDED");
 assert.equal(capturePinnedEvidence(current,pinned,current.result.lastCloseTime+hour,"owner-a"),null);
 assert.equal(capture({...current,result:{...current.result,rows:[bar(0,101),...current.result.rows.slice(1)]}}),null);
 assert.ok(Object.isFrozen(two)&&Object.isFrozen(two.bars)&&Object.isFrozen(two.bars[0]));
 const panel=readFileSync(new URL("../src/components/charts/veto-charts-context-panel.tsx",import.meta.url),"utf8");
 assert.ok(panel.includes('last:receipt&&change!=="CLOCK_REGRESSION"?receipt:last'));
 assert.ok(panel.includes("activePinChange=pinChange?.scope===pinScope&&pinChange.level===pinnedLevel"));
});
