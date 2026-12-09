import assert from "node:assert/strict";
import test from "node:test";
import { evaluateChartSetup, summarizeHypothesisLifecycle, captureHypothesisRevision, compareHypothesisRevisions, chartSetupAutopsy, chartSetupPlan, chartSetupExcursion, cockpitTimeframe, cockpitTimeframeCurrent, cockpitMtfReceiptCurrent, cockpitMtfScope, summarizeCockpitTimeframes, summarizeCockpitActivity, COCKPIT_MTF_INTERVALS, trackChartSetup } from "../src/domain/chart-decision-cockpit.ts";

import { restoreCockpitObservation, serializeCockpitObservation } from "../src/domain/chart-cockpit-observations.ts";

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


test("MTF receipts expire at the next settled interval and reject invalid clocks",()=>{
 const close=Date.UTC(2026,11,3,12);
 assert.equal(cockpitTimeframeCurrent(close,"15m",close),true);
 assert.equal(cockpitTimeframeCurrent(close,"15m",close+span+1999),true);
 assert.equal(cockpitTimeframeCurrent(close,"15m",close+span+2000),false);
 assert.equal(cockpitTimeframeCurrent(close,"4h",close+span+2000),true);
 assert.equal(cockpitTimeframeCurrent(close,"15m",close-1),false);
 assert.equal(cockpitTimeframeCurrent(close-1,"15m",close),false);
 assert.equal(cockpitTimeframeCurrent(close,"bad",close),false);
 assert.equal(cockpitTimeframeCurrent(close,"15m",NaN),false);
});
test("MTF identity changes for a different market, revision, interval or owner",()=>{
 const scope=cockpitMtfScope("BTC","15m","slice-a",false,"owner-a");
 for(const args of [["ETH","15m","slice-a",false,"owner-a"],["BTC","4h","slice-a",false,"owner-a"],
 ["BTC","15m","slice-b",false,"owner-a"],["BTC","15m","slice-a",true,"owner-a"],
 ["BTC","15m","slice-a",false,"owner-b"]])assert.notEqual(cockpitMtfScope(...args),scope);
 assert.equal(cockpitMtfScope("BTC","15m","slice-a",false,"owner-a"),scope);
});
test("MTF UI uses exact scope and revalidates each interval before conflict display",async()=>{
 const {readFileSync}=await import("node:fs");
 const s=readFileSync("src/components/charts/veto-decision-cockpit.tsx","utf8");
 assert.ok(s.includes("timeframes.scope===mtfScope"));
 assert.ok(s.includes("setTimeframes({ scope:mtfScope, asOf: context.asOf"));
 assert.ok(s.includes("cockpitTimeframeCurrent(frame.view.close,frame.interval,now)"));
 assert.ok(s.includes("summarizeCockpitTimeframes(currentFrames)"));
 assert.ok(s.includes("currentFrames.map(frame => <li"));
});

test("MTF coverage never claims agreement on missing or duplicate intervals",()=>{
 const frames=COCKPIT_MTF_INTERVALS.map(interval=>({interval,view:{direction:"UP"}}));
 assert.deepEqual(summarizeCockpitTimeframes(frames),{state:"ALIGNED_UP",covered:5,total:5,counts:{UP:5,DOWN:0,RANGE:0}});
 assert.equal(summarizeCockpitTimeframes(frames.slice(1)).state,"INCOMPLETE");
 assert.equal(summarizeCockpitTimeframes([...frames,frames[0]]).covered,4);
 assert.equal(summarizeCockpitTimeframes(frames.map(f=>({...f,view:null}))).covered,0);
 assert.equal(summarizeCockpitTimeframes([...frames.slice(1),{interval:"bad",view:{direction:"UP"}}]).state,"INCOMPLETE");
});
test("MTF conflict takes precedence over missing evidence; range is not direction",()=>{
 const frames=COCKPIT_MTF_INTERVALS.map(interval=>({interval,view:{direction:"DOWN"}}));
 assert.equal(summarizeCockpitTimeframes(frames).state,"ALIGNED_DOWN");
 const range=frames.map(f=>({...f,view:{direction:"RANGE"}}));
 assert.equal(summarizeCockpitTimeframes(range).state,"RANGE");
 assert.equal(summarizeCockpitTimeframes([range[0],...frames.slice(1)]).state,"MIXED");
 assert.equal(summarizeCockpitTimeframes([frames[0],{interval:"1h",view:{direction:"UP"}}]).state,"CONFLICT");
});
test("MTF structure evidence uses only the admitted closed prefix",()=>{
 const rows=Array.from({length:70},(_,i)=>bar(i,100));
 const asOf=rows.at(-1).closeTime+1;
 const view=cockpitTimeframe(rows,"15m",asOf);
 assert.ok(view);
 assert.equal(view.swingState,null);
 assert.equal(view.latestEvent,null);
 assert.equal(view.latestFailure,null);
 assert.deepEqual(cockpitTimeframe([...rows,bar(70,500)],"15m",asOf),view);
});

test("MTF uses strict native candle geometry without admitting future rows",()=>{
 const rows=Array.from({length:70},(_,i)=>bar(i,100+i*.2));
 const asOf=rows.at(-1).closeTime+1;
 for(const venue of ["hyperliquid","binance-spot","binance-usdm"]){
  const view=cockpitTimeframe(rows,"15m",asOf,venue);
  assert.ok(view);assert.equal(view.close,asOf);
  assert.deepEqual(cockpitTimeframe([...rows,{...bar(70),volume:-1}],"15m",asOf,venue),view);
  for(const patch of [{openTime:rows[0].openTime+1},{closeTime:rows[0].closeTime+1},{trades:-1},{trades:0.5},{closeTime:NaN},{volume:-1}]){
   assert.equal(cockpitTimeframe([{...rows[0],...patch},...rows.slice(1)],"15m",asOf,venue),null);
  }
  assert.equal(cockpitTimeframe([...rows,{...rows[0],volume:999}],"15m",asOf,venue),null);
  assert.equal(cockpitTimeframe(rows.filter((_,i)=>i!==20),"15m",asOf,venue),null);
 }
 assert.equal(cockpitTimeframe(rows,"15m",asOf+0.5),null);
 assert.equal(cockpitTimeframe(rows,"15m",asOf,"unknown"),null);
});
test("MTF requests retire on exact scope and race the transport against a shared deadline",async()=>{
 const {readFileSync}=await import("node:fs");
 const s=readFileSync("src/components/charts/veto-decision-cockpit.tsx","utf8");
 assert.ok(s.includes("[mtfScope,context.asOf,context.replaying,available]"));
 assert.ok(s.includes("mtfRequest.current=null;retired?.abort()"));
 assert.ok(s.includes("setLoading(false);setTimeframes(null)"));
 assert.ok(s.includes("if (!available || context.replaying || mtfRequest.current) return"));
 assert.ok(s.includes("Promise.race([fetchCandles(context.symbol, interval, 96, controller.signal),cancelled])"));
 assert.ok(s.includes("window.setTimeout(()=>controller.abort(),7_000)"));
 assert.ok(s.includes("if(mtfRequest.current!==controller)return"));
 assert.ok(s.includes("if(mtfRequest.current===controller){mtfRequest.current=null;setLoading(false);}"));
 assert.ok(s.includes("window.clearTimeout(deadline)"));
 assert.ok(s.includes('source==="BINANCE_SPOT"?"binance-spot":source==="BINANCE_USDM"?"binance-usdm":"hyperliquid"'));
 assert.ok(s.includes("cockpitTimeframe(rows, interval, asOf,venue)"));
});

test("MTF activity coverage validates distinct fresh intervals and their own baselines",()=>{
 const now=1800000000000,spans={"5m":300000,"15m":900000,"1h":3600000,"4h":14400000,"1d":86400000};
 const frames=COCKPIT_MTF_INTERVALS.map(interval=>{
  const span=spans[interval],close=Math.floor(now/span)*span;
  return {interval,view:{close,volatility:{intervalMs:span,lastCloseTime:close-1,windowBars:20,realized20Pct:2,previousRealized20Pct:1,normalizedAtr14Pct:1,ratio:2,regime:"EXPANDING"},volumeActivity:{intervalMs:span,lastCloseTime:close-1,baselineBars:20,lastBaseVolume:2,priorMeanBaseVolume:1,relativeVolume:2,activity:"ELEVATED"}}};
 });
 const run=(f=frames,t=now)=>summarizeCockpitActivity(f,t);
 const r=run();
 assert.equal(r.volatilityState,"ALL_EXPANDING");
 assert.equal(r.volatilityCovered,5);
 assert.equal(r.volumeCovered,5);
 assert.equal(r.volume.ELEVATED,5);
 assert.equal(r.authorizesTrade,false);
 assert.equal(r.independentConfirmation,false);
 assert.equal(run([...frames,frames[0]]).volatilityCovered,4);
 assert.equal(run(frames.slice(1)).volatilityState,"INCOMPLETE");
 assert.equal(run(frames,now+86400000).volatilityCovered,0);
 assert.equal(run(frames,NaN).volumeCovered,0);
 const patch=(key,values)=>[{...frames[0],view:{...frames[0].view,[key]:{...frames[0].view[key],...values}}},...frames.slice(1)];
 assert.equal(run(patch("volatility",{realized20Pct:.5,ratio:.5,regime:"COMPRESSING"})).volatilityState,"MIXED");
 assert.equal(run(patch("volatility",{intervalMs:900000})).volatilityCovered,4);
 assert.equal(run(patch("volatility",{lastCloseTime:frames[0].view.close})).volatilityCovered,4);
 assert.equal(run(patch("volatility",{ratio:3})).volatilityCovered,4);
 assert.equal(run(patch("volatility",{regime:"STABLE"})).volatilityCovered,4);
 assert.equal(run(patch("volumeActivity",{relativeVolume:NaN})).volumeCovered,4);
 assert.equal(run(patch("volumeActivity",{activity:"LOW"})).volumeCovered,4);
 assert.equal(run(patch("volumeActivity",{priorMeanBaseVolume:0,relativeVolume:null,activity:"FROM_ZERO"})).volume.FROM_ZERO,1);
 assert.equal(run(patch("volatility",{realized20Pct:0,previousRealized20Pct:0,ratio:null,regime:"FLAT"})).volatility.FLAT,1);
});

test("Scenario challenge reproduces exact boundaries and distinguishes alternative from authorization",async()=>{
 const {buildChartScenarios,challengeChartScenario,scenarioChallengeLabel}=await import("../src/domain/chart-scenarios.ts");
 const c=context([origin],{objects:objects.map(o=>({...o,asOf:origin.closeTime+1})),structure:{status:"READY",latestSwingState:"HH / HL"},result:{rows:[origin],status:"READY",lastCloseTime:origin.closeTime,latestPrice:100,direction:"UP"}});
 const cases=buildChartScenarios(c),up=cases.find(s=>s.direction==="ABOVE"),down=cases.find(s=>s.direction==="BELOW");
 const review=challengeChartScenario(c,up);
 assert.equal(review.state,"CONDITIONAL_ONLY");
 assert.equal(review.authorizesTrade,false);
 assert.equal(review.alternative.trigger,95);
 assert.equal(review.alternative.direction,"BELOW");
 const opposing=challengeChartScenario(c,down);
 assert.equal(opposing.state,"CHALLENGED");
 assert.ok(opposing.issues.includes("OPPOSES_DIRECTION"));
 assert.ok(opposing.issues.includes("OPPOSES_SWING_STRUCTURE"));
 for(const patch of [{trigger:102},{invalidation:94},{contextKey:"different"},{createdAt:c.asOf+1},{evidenceObjectId:"target"},{horizonBars:5}])
  assert.equal(challengeChartScenario(c,{...up,...patch}).state,"UNAVAILABLE");
 for(const registry of [[...c.objects,c.objects[0]],c.objects.map(o=>o.id==="r"?{...o,asOf:c.asOf-1}:o),c.objects.map(o=>o.id==="r"?{...o,candleRefs:[]}:o)])
  assert.equal(challengeChartScenario({...c,objects:registry},up).state,"UNAVAILABLE");
 const one={...c,objects:c.objects.filter(o=>o.kind==="resistance_zone")};
 const only=buildChartScenarios(one).find(s=>s.direction==="ABOVE");
 const partial=challengeChartScenario(one,only);
 assert.ok(partial.issues.includes("INVALIDATION_MISSING"));
 assert.ok(partial.issues.includes("ALTERNATIVE_UNAVAILABLE"));
 assert.equal(partial.alternative,null);
 assert.equal(partial.authorizesTrade,false);
 assert.ok(scenarioChallengeLabel("INVALIDATION_MISSING",true).includes("границы отмены"));
});

test("Hypothesis lifecycle separates a failed break, confirmation, invalidation and insufficient data",()=>{
 const summarize=rows=>summarizeHypothesisLifecycle(tracked,evaluateChartSetup(tracked,context(rows),true));
 assert.equal(summarize([origin]).state,"WAITING");
 assert.equal(summarize([origin,bar(1,105)]).state,"ACTIVE");
 const challenged=summarize([origin,bar(1,105),bar(2,101)]);
 assert.equal(challenged.state,"CHALLENGED");
 assert.equal(challenged.failedBreaks,1);
 assert.equal(challenged.firstConfirmation,null);
 const confirmed=summarize([origin,bar(1,105),bar(2,101),bar(3,104),bar(4,105)]);
 assert.equal(confirmed.state,"CONFIRMED");
 assert.equal(confirmed.failedBreaks,1);
 assert.equal(confirmed.firstConfirmation,bar(4).closeTime+1);
 assert.equal(confirmed.authorizesTrade,false);
 assert.equal(confirmed.historicalPerformanceVerified,false);
 assert.equal(summarize([origin,bar(1,105),bar(2,106),bar(3,95)]).state,"INVALIDATED");
 assert.equal(summarize(Array.from({length:13},(_,i)=>bar(i))).state,"EXPIRED");
 const missing=summarize([origin,bar(1,105),bar(3,106)]);
 assert.equal(missing.state,"INSUFFICIENT");
 assert.equal(missing.failedBreaks,null);
 assert.equal(missing.firstConfirmation,null);
 assert.equal(missing.lastEvent,null);
 for(const patch of [{close:Infinity},{close:0},{volume:-1},{trades:1.5},{openTime:bar(2).openTime+1},{low:110},{high:90}]){
  const bad=summarize([origin,bar(1,105),{...bar(2,105),...patch}]);
  assert.equal(bad.state,"INSUFFICIENT");
  assert.equal(bad.evidenceIssue,"INVALID_BAR");
 }
 const badClock=context([origin,bar(1,105)]);
 assert.equal(evaluateChartSetup(tracked,{...badClock,asOf:badClock.asOf+1},true).evidenceIssue,"SOURCE");
 const absent=context([origin,bar(1,105)],{result:{status:"READY",rows:[origin],lastCloseTime:bar(1).closeTime}});
 assert.equal(evaluateChartSetup(tracked,absent,true).evidenceIssue,"GAP");
});

test("Scenario autopsy reconstructs terminal outcomes without claiming causal attribution or PnL",()=>{
 const run=rows=>chartSetupAutopsy(tracked,context(rows),true);
 assert.equal(run([origin]).status,"OPEN");
 assert.equal(run([origin,bar(1,104),bar(2,105)]).status,"OPEN");
 const early=run([origin,bar(1,95)]);
 assert.equal(early.status,"RECONSTRUCTED");
 assert.equal(early.review.outcome,"INVALIDATED_BEFORE_CONFIRMATION");
 assert.equal(early.review.terminalClose,95);
 assert.equal(early.review.terminalAt,bar(1).closeTime+1);
 assert.equal(early.review.observedBars,1);
 assert.equal(early.review.firstConfirmationAt,null);
 assert.equal(early.review.originToTerminalPricePct,-5);
 assert.equal(early.review.trigger,101);
 assert.equal(early.review.invalidation,95);
 assert.equal(early.realizedPnl,null);
 assert.equal(early.causalAttribution,false);
 assert.equal(early.authorizesTrade,false);
 const late=run([origin,bar(1,104),bar(2,101),bar(3,104),bar(4,105),bar(5,94),bar(6,200)]);
 assert.equal(late.review.outcome,"INVALIDATED_AFTER_CONFIRMATION");
 assert.equal(late.review.firstConfirmationAt,bar(4).closeTime+1);
 assert.equal(late.review.failedBreaks,1);
 assert.equal(late.review.observedBars,5);
 assert.equal(late.review.terminalClose,94);
 assert.equal(run(Array.from({length:13},(_,i)=>bar(i))).review.outcome,"EXPIRED_UNCONFIRMED");
 assert.equal(run(Array.from({length:13},(_,i)=>bar(i,i===0?100:105))).review.outcome,"EXPIRED_AFTER_CONFIRMATION");
 for(const rows of [[bar(0,99),bar(1,94)],[origin,bar(2,94)],[origin,{...bar(1,94),volume:-1}]]){
  const bad=run(rows);assert.equal(bad.status,"INSUFFICIENT");assert.equal(bad.review,null);
 }
 assert.equal(chartSetupAutopsy(tracked,context([origin,bar(1,94)],{replaying:true}),true).status,"INSUFFICIENT");
});

test("Hypothesis memory distinguishes new evidence, same-cutoff corrections and unrelated observations",()=>{
 const capture=(rows,track=tracked,ready=true)=>captureHypothesisRevision(track,context(rows),ready);
 const a=capture([origin]),b=capture([origin,bar(1,104)]),c=capture([origin,bar(1,104),bar(2,105)]);
 assert.equal(compareHypothesisRevisions(a,b).kind,"STATE_CHANGED");
 assert.equal(compareHypothesisRevisions(b,c).currentState,"CONFIRMED");
 assert.equal(compareHypothesisRevisions(c,c).kind,"UNCHANGED");
 const corrected=capture([origin,bar(1,100),bar(2,105)]);
 const revised=compareHypothesisRevisions(c,corrected);
 assert.equal(revised.kind,"EVIDENCE_REVISED");
 assert.deepEqual(revised.changedBars,[bar(1).closeTime]);
 assert.equal(revised.currentState,"ACTIVE");
 assert.equal(revised.authorizesTrade,false);
 assert.equal(revised.persisted,false);
 assert.equal(compareHypothesisRevisions(c,b).kind,"CLOCK_REGRESSION");
 const different=capture([origin],{...tracked,scenario:{...tracked.scenario,trigger:102}});
 assert.equal(compareHypothesisRevisions(a,different).kind,"DIFFERENT_HYPOTHESIS");
 const unavailable=capture([origin,bar(1,104),bar(2,105)],tracked,false);
 assert.equal(compareHypothesisRevisions(c,unavailable).kind,"INSUFFICIENT");
 assert.equal(compareHypothesisRevisions(unavailable,c).kind,"RECOVERED");
 const conflict=capture([bar(0,99),bar(1,104),bar(2,105)]);
 assert.equal(compareHypothesisRevisions(c,conflict).kind,"EVIDENCE_CONFLICT");
 const waiting=capture([origin,bar(1,100)]);
 assert.equal(compareHypothesisRevisions(a,waiting).kind,"EVIDENCE_EXTENDED");
 const terminal=capture([origin,bar(1,94)]);
 const later=capture([origin,bar(1,94),bar(2,200)]);
 assert.equal(compareHypothesisRevisions(terminal,later).kind,"UNCHANGED");
 assert.equal(later.evidence.length,1);
});

test("Observation sessions isolate owners, market, timeframe and replay; restore rechecks identity",async()=>{
 const {readFileSync}=await import("node:fs");
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const cockpit=read("src/components/charts/veto-decision-cockpit.tsx");
 const journal=read("src/components/charts/veto-cockpit-observations.tsx");
 const scope=cockpit.match(/const sessionKey=(JSON.stringify\([^\n]+\));/)[1];
 const key=new Function("historyOwner","context","spot","return "+scope);
 const base={symbol:"BTC",interval:"15m",replaying:false,asOf:1000};
 const initial=key("owner-a",base,false);
 assert.equal(key("owner-a",{...base,asOf:2000},false),initial);
 for(const next of [key("owner-b",base,false),key(null,base,false),key("owner-a",{...base,symbol:"ETH"},false),key("owner-a",{...base,interval:"1h"},false),key("owner-a",{...base,replaying:true},false),key("owner-a",base,true)])assert.notEqual(next,initial);
 assert.ok(cockpit.includes("<ScopedDecisionCockpit key={sessionKey}"));
 assert.ok(journal.includes("JSON.stringify([props.owner,props.market,props.timeframe])"));
 assert.ok(journal.includes("<ScopedCockpitObservations key={journalKey}"));
 assert.ok(journal.includes('onClick={() => void run("restore",id)}'));
 assert.ok(journal.includes("snapshot.symbol!==market||snapshot.interval!==timeframe"));
 const begin=journal.indexOf("  async function run("),end=journal.indexOf("  const text =",begin);
 const code=journal.slice(begin,end).replace('operation: "load" | "save" | "remove" | "restore", id?: string','operation,id').replace("let result: typeof notice","let result");
 for(const variant of ["valid","foreign","retired","wrong-market","wrong-interval","missing"]){
  const pending={current:null},restored=[],notices=[],busy=[];
  const saved=variant==="missing"?[]:[{id:"row",track:{symbol:variant==="wrong-market"?"ETH":"BTC",interval:variant==="wrong-interval"?"1h":"15m"}}];
  const client={auth:{getUser:async()=>{if(variant==="retired"){pending.current.abort();pending.current=null;}return {data:{user:{id:variant==="foreign"?"owner-b":"owner-a"}}};}}};
  const run=new Function("client","pending","owner","market","timeframe","saved","setBusy","setNotice","setSaved","onRestore",code+";return run")(client,pending,"owner-a","BTC","15m",saved,v=>busy.push(v),v=>notices.push(v),()=>{},v=>restored.push(v));
  await run("restore","row");
  assert.equal(restored.length,variant==="valid"?1:0);
  assert.equal(pending.current,null);
  if(variant!=="retired")assert.equal(busy.at(-1),false);
  if(["foreign","wrong-market","wrong-interval","missing"].includes(variant))assert.equal(notices.at(-1),"unavailable");
 }
});

test("MTF receipt rejects future, expired and invalid clocks without using stale chart clock",()=>{
 const observed=1800000000000;
 assert.equal(cockpitMtfReceiptCurrent(observed,observed-1),false);
 assert.equal(cockpitMtfReceiptCurrent(observed,observed),true);
 assert.equal(cockpitMtfReceiptCurrent(observed,observed+119999),true);
 assert.equal(cockpitMtfReceiptCurrent(observed,observed+120000),false);
 for(const bad of [NaN,Infinity,0,-1,observed+.5]){
  assert.equal(cockpitMtfReceiptCurrent(bad,observed),false);
  assert.equal(cockpitMtfReceiptCurrent(observed,bad),false);
 }
});
test("MTF commit samples the actual clock before publishing and retires its local ticker",async()=>{
 const {readFileSync}=await import("node:fs");
 const s=readFileSync("src/components/charts/veto-decision-cockpit.tsx","utf8");
 assert.ok(s.includes("const now=mtfNow??parentNow"));
 assert.ok(s.includes("setMtfNow(Date.now());\n      setTimeframes"));
 assert.ok(s.includes("cockpitMtfReceiptCurrent(timeframes.observedAt,now)"));
 assert.ok(s.includes("window.setInterval(tick,1000)"));
 assert.ok(s.includes("window.clearInterval(timer)"));
 assert.ok(s.includes("document.removeEventListener(\"visibilitychange\",tick)"));
 assert.ok(s.includes("setTimeframes(null);setMtfNow(null)"));
});
