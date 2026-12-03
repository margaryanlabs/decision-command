import assert from "node:assert/strict";
import test from "node:test";
import { advanceChartSetup, evaluateChartSetup, chartSetupPlan, chartSetupExcursion, cockpitTimeframe, trackChartSetup } from "../src/domain/chart-decision-cockpit.ts";

import { restoreCockpitObservation, serializeCockpitObservation } from "../src/domain/chart-cockpit-observations.ts";
import {
  chartHypothesisChangeQuestion, chartHypothesisQuestion, chartHypothesisReply,
  isChartHypothesisChangeQuestion, isChartHypothesisQuestion,
} from "../src/domain/chart-hypothesis-ask.ts";

const span = 900_000;
const clock = Date.UTC(2026, 10, 21, 10);
const bar = (n, close = 100) => ({
  openTime: clock + n * span, closeTime: clock + (n + 1) * span - 1,
  open: close, close, high: close + 2, low: close - 2, volume: 12, trades: 6,
});
const origin = bar(0);
const object = (id, kind, price) => ({
  id, kind, price,
  symbol: "BTC", interval: "15m", source: "Hyperliquid/candleSnapshot", state: "CONFIRMED",
  confirmedAt: origin.closeTime, candleRefs: [origin.closeTime],
  anchors: [{ time: origin.closeTime, confirmedAt: origin.closeTime }],
});
const objects = [object("r", "resistance_zone", 101), object("s", "support_zone", 95),
  object("target", "resistance_zone", 115)];
const context = (rows, properties = {}) => ({
  symbol: "BTC", interval: "15m", asOf: rows.at(-1).closeTime + 1, objects, replaying: false,
  result: { rows, status: "READY", lastCloseTime: rows.at(-1).closeTime }, ...properties,
});
const candidate = {
  id: "case", contextKey: "slice", createdAt: origin.closeTime + 1,
  state: "CONDITIONAL", category: "PRIMARY", source: "RECONSTRUCTED_CANDLE_SLICE",
  algorithmVersion: "veto-conditional-scenarios/10.1", confirmation: "TWO_FUTURE_CONSECUTIVE_CLOSES",
  historicalOutcome: null, direction: "ABOVE", trigger: 101, invalidation: 95,
  evidenceObjectId: "r", opposingEvidenceObjectId: "s", horizonBars: 12,
};
const tracked = trackChartSetup(context([origin]), candidate, "slice");

test("a tracked case advances with two future closes and discards a failed first break", () => {
  assert.ok(tracked);
  const first = evaluateChartSetup(tracked, context([origin, bar(1, 104)]), true);
  assert.equal(first.state, "CONFIRMING");
  assert.equal(chartSetupPlan(tracked, first), null);
  const failed = evaluateChartSetup(tracked, context([origin, bar(1, 104), bar(2, 101)]), true);
  assert.equal(failed.state, "WATCHING");
  assert.equal(failed.events.at(-1).reason, "BREAK_FAILED");
  const valid = evaluateChartSetup(tracked, context([origin, bar(1, 104), bar(2, 105)]), true);
  assert.equal(valid.state, "CONFIRMED");
  assert.equal(valid.events.at(-1).at, bar(2).closeTime + 1);
  assert.deepEqual(chartSetupPlan(tracked, valid), {
    entry: [101, 105], worst: 105, stop: 95, risk: 10, stopPct: (10 / 105) * 100,
    targets: [{ price: 115, evidenceId: "target", rewardRisk: 1 }],
  });
  assert.equal(evaluateChartSetup(tracked, context([origin, bar(1, 104), bar(2, 105), bar(3, 94)]), true).state, "INVALIDATED");
});

test("cross-market, replay, missing, revised and future data cannot confirm a setup", () => {
  const rows = [origin, bar(1, 105), bar(2, 105)];
  assert.equal(evaluateChartSetup(tracked, context([bar(0, 99), ...rows.slice(1)]), true).evidenceIssue, "REVISED");
  assert.equal(evaluateChartSetup(tracked, context([origin, rows[2]]), true).evidenceIssue, "GAP");
  assert.equal(evaluateChartSetup(tracked, context(rows, { symbol: "BINANCE:SPOT:BTCUSDT" }), true).state, "DATA_UNAVAILABLE");
  assert.equal(evaluateChartSetup(tracked, context(rows, { replaying: true }), true).state, "DATA_UNAVAILABLE");
  const prefix = { ...context(rows.slice(0, 2)), result: { ...context(rows.slice(0, 2)).result, rows } };
  assert.equal(evaluateChartSetup(tracked, prefix, true).state, "CONFIRMING");
  assert.equal(trackChartSetup(context([origin]), candidate, "changed"), null);
});

test("an observed close cannot be revised into a different setup verdict", () => {
  const first = bar(1, 104);
  const second = bar(2, 105);
  const confirming = advanceChartSetup(tracked, context([origin, first]), true);
  assert.equal(confirming.evaluation.state, "CONFIRMING");
  assert.equal(confirming.track.checked.length, 1);
  const confirmed = advanceChartSetup(confirming.track, context([origin, first, second]), true);
  assert.equal(confirmed.evaluation.state, "CONFIRMED");
  assert.deepEqual(confirmed.evaluation.events.at(-1).closes, [
    { closeTime: first.closeTime, close: 104 }, { closeTime: second.closeTime, close: 105 },
  ]);
  assert.deepEqual(confirmed.evaluation.events.at(-1).level, { price: 101, evidenceId: "r" });

  const corrected = advanceChartSetup(confirmed.track, context([origin, bar(1, 100), second]), true);
  assert.equal(corrected.evaluation.state, "DATA_UNAVAILABLE");
  assert.equal(corrected.evaluation.evidenceIssue, "REVISED");
  assert.equal(corrected.evaluation.issueAt, first.closeTime);
  assert.equal(corrected.evaluation.lastChecked, null);
  assert.equal(chartSetupPlan(corrected.track, corrected.evaluation), null);
  assert.equal(corrected.track, confirmed.track);

  const invalidation = bar(3, 95);
  const resumed = advanceChartSetup(corrected.track, context([origin, first, second, invalidation]), true);
  assert.equal(resumed.evaluation.state, "INVALIDATED");
  assert.deepEqual(resumed.evaluation.lastChecked, { closeTime: invalidation.closeTime, close: 95 });
  assert.deepEqual(resumed.evaluation.events.at(-1).level, { price: 95, evidenceId: "s" });
  assert.equal(resumed.track.checked.length, 3);
});

test("a missing or incomplete provider bar cannot be substituted for a checked close", () => {
  const first = bar(1, 104);
  const review = advanceChartSetup(tracked, context([origin, first]), true);
  for (const rows of [
    [origin, bar(2, 105)],
    [origin, { ...first, openTime: first.openTime + 1 }, bar(2, 105)],
    [origin, { ...first, close: Infinity }, bar(2, 105)],
  ]) {
    const verdict = advanceChartSetup(review.track, context(rows), true);
    assert.equal(verdict.evaluation.state, "DATA_UNAVAILABLE");
    assert.equal(verdict.evaluation.issueAt, first.closeTime);
    assert.equal(verdict.track, review.track);
  }
  const broken = evaluateChartSetup(tracked, context([origin, { ...first, openTime: first.openTime + 1 }]), true);
  assert.equal(broken.evidenceIssue, "GAP");
});

test("a watched setup expires and stale or incomplete MTF data remains unavailable", () => {
  const rows = Array.from({ length: 70 }, (_, i) => bar(i));
  assert.equal(evaluateChartSetup(tracked, context(rows.slice(0, 13)), true).state, "EXPIRED");
  const time = rows.at(-1).closeTime + 1;
  assert.ok(cockpitTimeframe(rows, "15m", time));
  assert.equal(cockpitTimeframe(rows, "15m", time + span * 5), null);
  assert.equal(cockpitTimeframe(rows.slice(-7), "15m", time), null);
});

test("the journal restores a versioned snapshot for the exact market without trusting a stored outcome", () => {
  const saved = serializeCockpitObservation(tracked);
  assert.ok(saved);
  assert.deepEqual(restoreCockpitObservation(JSON.parse(JSON.stringify(saved)), "BTC", "15m"), tracked);
  assert.equal(restoreCockpitObservation(saved, "ETH", "15m"), null);
  assert.equal(restoreCockpitObservation(saved, "BTC", "4h"), null);
  assert.equal(restoreCockpitObservation({...saved, version: 2}, "BTC", "15m"), null);
  assert.equal(restoreCockpitObservation({...saved, frozen: [...saved.frozen, ...saved.frozen]}, "BTC", "15m"), null);
  const restored = restoreCockpitObservation({...saved, outcome: "CONFIRMED"}, "BTC", "15m");
  assert.equal(evaluateChartSetup(restored, context([origin]), true).state, "WATCHING");
});

test("saving and reopening a checked setup retains its exact candle prefix", () => {
  const rows = [origin, bar(1, 104), bar(2, 105)];
  const review = advanceChartSetup(tracked, context(rows), true);
  const saved = serializeCockpitObservation(review.track);
  assert.ok(saved);
  const restored = restoreCockpitObservation(JSON.parse(JSON.stringify(saved)), "BTC", "15m");
  assert.deepEqual(restored.checked, review.track.checked);
  assert.equal(evaluateChartSetup(restored, context(rows), true).state, "CONFIRMED");
  assert.equal(evaluateChartSetup(restored, context([origin, rows[1], bar(2, 101)]), true).evidenceIssue, "REVISED");
  for (const checked of [saved.checked.slice(1), [saved.checked[0], saved.checked[0]], saved.checked.toReversed()]) {
    assert.equal(restoreCockpitObservation({ ...saved, checked }, "BTC", "15m"), null);
  }
});

test("excursion starts after confirmation and stops on the invalidation close", () => {
  const source = [origin, bar(1, 104), bar(2, 105)];
  const first = context(source);
  assert.equal(chartSetupExcursion(tracked, evaluateChartSetup(tracked, first, true), first), null);
  const slice = context([...source, bar(3, 110), bar(4, 94), bar(5, 207)]);
  const receipt = chartSetupExcursion(tracked, evaluateChartSetup(tracked, slice, true), slice);
  assert.equal(receipt.bars, 2);
  assert.equal(receipt.favorable, (112 - 105) * 100 / 105);
  assert.equal(receipt.adverse, (105 - 92) * 100 / 105);
  assert.equal(receipt.terminal, true);
});


test("chart position sizing respects spot capital and explicit derivative leverage",async()=>{
 const {chartPositionNotionalCap,tradeRiskBudgetPreview}=await import("../src/domain/veto-trade-risk-preview.ts");
 assert.equal(chartPositionNotionalCap(1000,false),1000);
 assert.equal(chartPositionNotionalCap(1000,false,125),1000);
 assert.equal(chartPositionNotionalCap(1000,true,3),3000);
 assert.equal(chartPositionNotionalCap(1000,true),null);
 assert.equal(chartPositionNotionalCap(1000,true,0),null);
 assert.equal(chartPositionNotionalCap(1000,true,126),null);
 assert.equal(chartPositionNotionalCap(NaN,false),null);
 assert.equal(chartPositionNotionalCap(1e9,true,125),1e9);
 const risk={side:"LONG",entry:100,stop:99.9,accountEquityUsd:1000,riskBudgetPct:1};
 assert.equal(tradeRiskBudgetPreview({...risk,maxNotionalUsd:chartPositionNotionalCap(1000,false)}).hypotheticalNotionalCeilingUsd,1000);
 assert.equal(tradeRiskBudgetPreview({...risk,maxNotionalUsd:chartPositionNotionalCap(1000,true,3)}).hypotheticalNotionalCeilingUsd,3000);
 assert.equal(tradeRiskBudgetPreview({...risk,maxNotionalUsd:1000}).authorizesTrade,false);
 const {readFileSync}=await import("node:fs");
 const cockpit=readFileSync("src/components/charts/veto-decision-cockpit.tsx","utf8");
 assert.match(cockpit,/onPlan\(plan.worst, plan.stop, plan.targets\[0\]!.price, currentTrack.scenario.direction === "ABOVE" \? "LONG" : "SHORT"\)/);
});


test("local draft risk review reports blockers and never authorizes execution",async()=>{
 const {reviewChartPositionDraft,tradeRiskPreview}=await import("../src/domain/veto-trade-risk-preview.ts");
 const inputs={side:"LONG",entry:100,stop:99,target:103,positionUsd:100,accountEquityUsd:1000,maxAccountRiskPct:1,estimatedRoundTripCostPct:0.2};
 const preview=tradeRiskPreview(inputs);
 const review=reviewChartPositionDraft({ready:true,preview,buyingPowerCap:1000});
 assert.equal(review.state,"MODEL_REVIEW_ONLY");
 assert.deepEqual(review.reasons,[]);
 assert.equal(review.tradeAuthorized,false);
 assert.equal(review.firewallAdmission,"NOT_REQUESTED");
 assert.equal(review.execution,"DISABLED");
 const check=(p,cap=1000,ready=true)=>reviewChartPositionDraft({ready,preview:p,buyingPowerCap:cap});
 assert.ok(check(null,1000,false).reasons.includes("SOURCE_UNAVAILABLE"));
 assert.ok(check(null).reasons.includes("INVALID_DRAFT"));
 assert.ok(check(preview,null).reasons.includes("BUYING_POWER_UNKNOWN"));
 assert.ok(check(preview,99).reasons.includes("BUYING_POWER_EXCEEDED"));
 const {estimatedRoundTripCostPct,...withoutCosts}=inputs;
 assert.ok(check(tradeRiskPreview(withoutCosts)).reasons.includes("COSTS_UNSPECIFIED"));
 assert.ok(check(tradeRiskPreview({...inputs,positionUsd:1000})).reasons.includes("RISK_LIMIT_EXCEEDED"));
 assert.ok(check(tradeRiskPreview({...inputs,target:100.1})).reasons.includes("NET_TARGET_NONPOSITIVE"));
 for(const item of [check(null),check(preview,null),check(preview,99),check(preview,1000,false)]){
   assert.equal(item.state,"WAIT");
   assert.equal(item.tradeAuthorized,false);
 }
});


test("decision memory refuses a hypothesis whose exact trigger or invalidation cannot be reproduced",()=>{
 const c=context([origin]);
 assert.ok(trackChartSetup(c,candidate,"slice"));
 for(const patch of [
   {trigger:102},{invalidation:94},{invalidation:null},{opposingEvidenceObjectId:null},
   {evidenceObjectId:"target"},{direction:"BELOW"},{horizonBars:5},
   {source:"MANUAL"},{confirmation:"ONE_CLOSE"}
 ]) assert.equal(trackChartSetup(c,{...candidate,...patch},"slice"),null);
 for(const registry of [
   objects.filter(o=>o.id!=="s"),
   [...objects,objects[0]],
   objects.map(o=>o.id==="r"?{...o,state:"CANDIDATE"}:o),
   objects.map(o=>o.id==="s"?{...o,source:"Binance/klines"}:o)
 ]) assert.equal(trackChartSetup({...c,objects:registry},candidate,"slice"),null);
 assert.equal(trackChartSetup({...c,asOf:c.asOf+1},{...candidate,createdAt:c.asOf+1},"slice"),null);
});

test("Ask VETO explains the tracked hypothesis using the original thresholds and exact candle proofs", () => {
  const first = bar(1, 104), second = bar(2, 105);
  const ready = context([origin, first, second]);
  const checked = advanceChartSetup(tracked, ready, true);
  const early = context([origin, first]);
  const pending = chartHypothesisReply(early, advanceChartSetup(tracked, early, true), true);
  assert.match(pending.conclusion, /Одно закрытие/);
  assert.ok(pending.evidence.some(line => line.endsWith(" · 104")));

  const confirmed = chartHypothesisReply(ready, checked, false);
  assert.match(confirmed.conclusion, /confirmed at this cutoff/);
  assert.ok(confirmed.evidence.includes("Confirmation requires two closes · > 101"));
  assert.ok(confirmed.evidence.includes("Invalidation on a close · ≤ 95"));
  assert.ok(confirmed.evidence.includes("Confirmation closes · " +
    new Date(first.closeTime + 1).toISOString() + " · 104 / " +
    new Date(second.closeTime + 1).toISOString() + " · 105"));
  assert.equal(confirmed.action, null);

  const end = bar(3, 95);
  const later = context([origin, first, second, end]);
  const invalidated = chartHypothesisReply(later, advanceChartSetup(checked.track, later, true), true);
  assert.match(invalidated.conclusion, /Гипотеза отменена/);
  assert.ok(invalidated.evidence.includes("Закрытие отмены · " + new Date(end.closeTime + 1).toISOString() + " · 95"));
  assert.equal(invalidated.action, null);
});

test("Ask VETO withholds a hypothesis verdict when a saved confirming candle is revised", () => {
  const initial = context([origin, bar(1, 104), bar(2, 105)]);
  const checked = advanceChartSetup(tracked, initial, true).track;
  const restored = restoreCockpitObservation(JSON.parse(JSON.stringify(serializeCockpitObservation(checked))), "BTC", "15m");
  assert.ok(restored);
  const corrected = context([origin, bar(1, 100), bar(2, 105)]);
  const staleReply = chartHypothesisReply(corrected, advanceChartSetup(tracked, initial, true), true);
  assert.match(staleReply.conclusion, /приостановлен/);
  assert.deepEqual(staleReply.evidence, ["Ожидается проверка текущего рыночного среза."]);
  const reply = chartHypothesisReply(corrected, advanceChartSetup(restored, corrected, true), true);
  assert.match(reply.conclusion, /приостановлен/);
  assert.deepEqual(reply.evidence, [
    "Источник изменил ранее проверенную свечу.",
    "Свеча для перепроверки · " + new Date(bar(1).closeTime + 1).toISOString(),
  ]);
  assert.deepEqual(reply.evidenceIds, []);
  assert.equal(reply.action, null);
});

test("Ask VETO preserves expiration and absence of an invalidation threshold", () => {
  const noBoundary = { ...tracked, scenario: { ...tracked.scenario, invalidation: null, opposingEvidenceObjectId: null } };
  const observed = [origin, bar(1, 104), bar(2, 105)];
  const live = context(observed);
  assert.ok(chartHypothesisReply(live, advanceChartSetup(noBoundary, live, true), false).evidence
    .some(line => line.includes("invalidation threshold was unavailable")));
  const closed = Array.from({ length: 10 }, (_, i) => bar(i + 3, 105));
  const elapsed = context([...observed, ...closed]);
  const expired = chartHypothesisReply(elapsed, advanceChartSetup(tracked, elapsed, true), false);
  assert.match(expired.conclusion, /window has ended/);
  assert.ok(expired.evidence.some(line => line.startsWith("Final close in the window")));
});

test("hypothesis questions stay read-only and ask for a live observation when needed", () => {
  for (const ask of [chartHypothesisQuestion(true), chartHypothesisQuestion(false), "Сценарий ещё в силе?"]) {
    assert.equal(isChartHypothesisQuestion(ask), true);
  }
  assert.equal(isChartHypothesisQuestion("Что может опровергнуть сценарий?"), false);
  const observed = context([origin, bar(1, 104)]);
  assert.match(chartHypothesisReply(observed, null, true).conclusion, /Откройте наблюдение/);
  assert.match(chartHypothesisReply(observed, advanceChartSetup(tracked, observed, false), false).conclusion, /on hold/);
  assert.match(chartHypothesisReply({ ...observed, replaying: true }, null, false).conclusion, /live chart/);
});

test("a shared observation advances through new closes and retains its verified evidence after a revision", () => {
  const snapshots = [
    { rows: [origin, bar(1, 104)], expected: "CONFIRMING", checked: 1 },
    { rows: [origin, bar(1, 104), bar(2, 105)], expected: "CONFIRMED", checked: 2 },
    { rows: [origin, bar(1, 100), bar(2, 105)], expected: "DATA_UNAVAILABLE", checked: 2 },
    { rows: [origin, bar(1, 104), bar(2, 105), bar(3, 95)], expected: "INVALIDATED", checked: 3 },
  ];
  let observation = tracked;
  for (const snapshot of snapshots) {
    const current = context(snapshot.rows);
    const review = advanceChartSetup(observation, current, true);
    const answer = chartHypothesisReply(current, review, true);
    assert.equal(review.evaluation.state, snapshot.expected);
    assert.equal(review.track.checked.length, snapshot.checked);
    assert.equal(answer.action, null);
    if (snapshot.expected === "DATA_UNAVAILABLE") {
      assert.equal(review.track, observation);
      assert.match(answer.conclusion, /приостановлен/);
    }
    observation = review.track;
  }
});

test("Ask VETO compares the previous and current checked closes with only the changes in that interval", () => {
  const first = bar(1, 104);
  const second = bar(2, 105);
  const end = bar(3, 95);
  const prior = context([origin, first, second]);
  const earlier = advanceChartSetup(tracked, prior, true);
  const current = context([origin, first, second, end]);
  const review = advanceChartSetup(earlier.track, current, true);
  const reply = chartHypothesisReply(current, review, true, true);

  assert.match(reply.conclusion, /Гипотеза отменена/);
  assert.equal(reply.evidence[0], "Сравнение закрытий · " +
    new Date(second.closeTime + 1).toISOString() + " → " + new Date(end.closeTime + 1).toISOString());
  assert.equal(reply.evidence[1], "Статус · подтверждена → отменена");
  assert.ok(reply.evidence.includes("Закрытие отмены · " + new Date(end.closeTime + 1).toISOString() + " · 95"));
  assert.ok(!reply.evidence.some(line => line.startsWith("Закрытия подтверждения")));
  assert.equal(reply.action, null);
});

test("Ask VETO reports unchanged status separately from an interim breakout that failed", () => {
  const data = context([origin, bar(1, 104), bar(2, 100)]);
  const review = advanceChartSetup(tracked, data, true);
  const returned = chartHypothesisReply(data, review, false, true);
  assert.match(returned.conclusion, /returned to its previous value/);
  assert.ok(returned.evidence.some(line => line.startsWith("First qualifying close")));
  assert.ok(returned.evidence.some(line => line.startsWith("Close back through the threshold")));

  const data2 = context([origin, bar(1, 104), bar(2, 100), bar(3, 99)]);
  const review2 = advanceChartSetup(review.track, data2, true);
  const unchanged = chartHypothesisReply(data2, review2, true, true);
  assert.match(unchanged.conclusion, /статус сохранился/);
  assert.equal(unchanged.evidence[1], "Статус · под наблюдением");
  assert.ok(!unchanged.evidence.some(line => line.startsWith("Возврат за порог")));
});

test("Ask VETO waits for a new verified close before comparing and holds comparisons after revisions", () => {
  const first = bar(1, 104);
  const good = context([origin, first]);
  const before = advanceChartSetup(tracked, good, true);
  const originOnly = context([origin]);
  assert.match(chartHypothesisReply(originOnly, advanceChartSetup(tracked, originOnly, true), true, true)
    .conclusion, /после следующего/);
  const revised = context([origin, bar(1, 100)]);
  const refused = chartHypothesisReply(revised, advanceChartSetup(before.track, revised, true), true, true);
  assert.match(refused.conclusion, /приостановлен/);
  assert.ok(refused.evidence.every(line => !line.startsWith("Статус")));
});

test("general chart change questions only select hypothesis comparison when a tracked answer is open", () => {
  assert.equal(isChartHypothesisChangeQuestion("Что изменилось?", false), false);
  assert.equal(isChartHypothesisChangeQuestion("What changed?", false), false);
  assert.equal(isChartHypothesisChangeQuestion("Что изменилось?", true), true);
  assert.equal(isChartHypothesisChangeQuestion("Что изменилось с прошлой проверки?", true), true);
  assert.equal(isChartHypothesisChangeQuestion("What changed in RSI?", true), false);
  assert.equal(isChartHypothesisChangeQuestion(chartHypothesisChangeQuestion(false), false), true);
  assert.equal(isChartHypothesisChangeQuestion(chartHypothesisChangeQuestion(true), false), true);
});

test("saving and reopening restores the comparison and uses the saved cutoff for later candles", () => {
  const first = bar(1, 104), second = bar(2, 105), last = bar(3, 95);
  const early = context([origin, first]);
  const before = advanceChartSetup(tracked, early, true);
  const confirmed = context([origin, first, second]);
  const review = advanceChartSetup(before.track, confirmed, true);
  const saved = JSON.parse(JSON.stringify(serializeCockpitObservation(review.track)));
  assert.equal(saved.version, 1);
  assert.equal(saved.previousCheckedClose, first.closeTime);
  assert.equal(saved.checked.at(-1)[0], second.closeTime);
  const restored = restoreCockpitObservation(saved, "BTC", "15m");
  assert.equal(restored.previousCheckedClose, first.closeTime);
  const same = advanceChartSetup(restored, confirmed, true);
  assert.equal(same.track, restored);
  const answer = chartHypothesisReply(confirmed, same, true, true);
  assert.equal(answer.evidence[1], "Статус · ожидает второго закрытия → подтверждена");

  const next = context([origin, first, second, last]);
  const advanced = advanceChartSetup(restored, next, true);
  assert.equal(advanced.track.previousCheckedClose, second.closeTime);
  const later = chartHypothesisReply(next, advanced, true, true);
  assert.ok(later.evidence[0].startsWith("Сравнение закрытий · " + new Date(second.closeTime + 1).toISOString()));
  assert.equal(later.evidence[1], "Статус · подтверждена → отменена");
});

test("the journal accepts earlier snapshots and rejects an invented comparison anchor", () => {
  const first = bar(1, 104), second = bar(2, 105), end = bar(3, 95);
  const same = context([origin, first, second]);
  const observed = advanceChartSetup(tracked, same, true);
  const saved = serializeCockpitObservation(observed.track);
  const { previousCheckedClose, ...legacy } = saved;
  assert.equal(previousCheckedClose, origin.closeTime);
  const restored = restoreCockpitObservation(legacy, "BTC", "15m");
  const review = advanceChartSetup(restored, same, true);
  assert.equal(review.track.previousCheckedClose, undefined);
  assert.match(chartHypothesisReply(same, review, false, true).conclusion, /after the next verified close/);
  const withNewBar = context([origin, first, second, end]);
  assert.equal(advanceChartSetup(restored, withNewBar, true).track.previousCheckedClose, second.closeTime);
  for (const bad of [
    { ...saved, previousCheckedClose: first.closeTime - 1 },
    { ...saved, previousCheckedClose: second.closeTime },
    { ...saved, previousCheckedClose: end.closeTime },
    { ...saved, previousCheckedClose: origin.closeTime - 900_000 },
    { ...saved, checked: undefined },
  ]) {
    assert.equal(restoreCockpitObservation(bad, "BTC", "15m"), null);
  }
  const revised = context([origin, bar(1, 99), second]);
  const withheld = advanceChartSetup(restoreCockpitObservation(saved, "BTC", "15m"), revised, true);
  assert.equal(withheld.track.previousCheckedClose, saved.previousCheckedClose);
  assert.match(chartHypothesisReply(revised, withheld, true, true).conclusion, /приостановлен/);
});
