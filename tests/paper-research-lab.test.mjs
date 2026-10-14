import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {
 analyzeResearchRun,computeResearchSlice,distributionOfTradeReturns,
 researchCostStress,sharedResearchEligibility,
} from "../src/domain/paper-research-lab.ts";
import {buildReplayTrades} from "../src/domain/paper-trade-replay.ts";

const base=Date.parse("2026-10-13T08:00:00Z"),now=base+48*3600_000;
const fill=(id,side,time,pnl=0,extra={})=>({
 id,side,created_at:new Date(time).toISOString(),
 modeled_price:side==="BUY"?100:101,qty:1,notional_usd:side==="BUY"?100:101,
 fee_usd:side==="BUY"?.1:.101,realized_pnl_delta:pnl,
 reason:side==="BUY"?"MOMENTUM_4_12":"TAKE_PROFIT",...extra,
});
const run=(pnl=[],opts={})=>{
 const fills=pnl.flatMap((value,i)=>{
   const at=base+i*45*60_000;
   return [fill("b"+i,"BUY",at),fill("c"+i,"CLOSE",at+5*60_000,value)];
 });
 return {id:"run-1",symbol:"BTC",strategy:"MOMENTUM",status:"RUNNING",
   initial:1000,fills,...opts};
};
test("multi-trade receipt contains only actual chronological matched paper close outcomes",()=>{
 const cohort=analyzeResearchRun(run([2,-1,0,3]),now);
 assert.equal(cohort.stats.count,4);
 assert.equal(cohort.stats.sumUsd,4);
 assert.equal(cohort.quality.matched,4);
 assert.equal(cohort.stats.winRatePct,null);
 assert.equal(cohort.stats.profitFactor,null);
 assert.equal(cohort.stats.maxClosedDrawdownUsd,1);
 assert.equal(cohort.evidence,"VERY_EARLY");
 assert.equal(cohort.trades[0].entryGrossUsd,100);
 assert.ok(Math.abs(cohort.trades[0].returnPct-2/100.1*100)<1e-8);
 assert.ok(Math.abs(cohort.trades[0].feesUsd-.201)<1e-8);
});
test("win rate and profit factor never appear until sample minimums",()=>{
 const four=analyzeResearchRun(run([1,2,-1,-2]),now);
 assert.equal(four.stats.winRatePct,null);
 assert.equal(four.stats.profitFactor,null);
 const ten=analyzeResearchRun(run([1,1,1,1,1,1,-1,-1,-1,-1]),now);
 assert.equal(ten.stats.winRatePct,60);
 assert.equal(ten.stats.profitFactor,1.5);
 assert.equal(ten.evidence,"SMALL_SAMPLE");
});
test("all wins never manufacture finite profit factor",()=>{
 const all=analyzeResearchRun(run(Array(12).fill(2)),now);
 assert.equal(all.stats.profitFactor,null);
 assert.equal(all.stats.winRatePct,100);
});
test("30+ episodes unlock fixed chronological later-period descriptive readout, not automatic validation",()=>{
 const pnls=Array.from({length:40},(_,i)=>i<28?2:-1);
 const cohort=analyzeResearchRun(run(pnls),now);
 assert.equal(cohort.stats.count,40);
 assert.equal(cohort.splitIndex,28);
 assert.equal(cohort.early.count,28);
 assert.equal(cohort.later.count,12);
 assert.ok(cohort.early.meanReturnPct>0);
 assert.ok(cohort.later.meanReturnPct<0);
 assert.equal(cohort.evidence,"LATER_PERIOD_DIAGNOSTIC");
 assert.equal(cohort.validationEligible,true);
 assert.equal(cohort.quality.truncated,false);
});
test("sample retention 100 fills supports at most 50 observed completed episodes, not lifetime",()=>{
 const pnl=Array(50).fill(1);
 const cohort=analyzeResearchRun(run(pnl),now);
 assert.equal(cohort.stats.count,50);
 assert.equal(cohort.quality.sourceFills,100);
 assert.equal(cohort.quality.truncated,true);
 assert.equal(buildReplayTrades(run(pnl).fills,now).length,30);
 assert.equal(buildReplayTrades(run(pnl).fills,now,100).length,50);
});
test("orphan CLOSE, duplicate fill and overlapping BUY never create completed outcomes",()=>{
 const f=[
 fill("c0","CLOSE",base-6*60_000,100),
 fill("b0","BUY",base),
 fill("b0","BUY",base),
 fill("b1","BUY",base+60_000),
 fill("c1","CLOSE",base+2*60_000,500),
 ];
 const cohort=analyzeResearchRun(run([],{fills:f}),now);
 assert.equal(cohort.stats.count,0);
 assert.equal(cohort.evidence,"NO_CLOSED_TRADES");
 assert.equal(cohort.stats.maxClosedDrawdownUsd,null);
});
test("mismatched quantities and malformed outcomes cannot invent a valid closing",()=>{
 const f=[fill("b","BUY",base),fill("c","CLOSE",base+60_000,10,{qty:3})];
 const cohort=analyzeResearchRun(run([],{fills:f}),now);
 assert.equal(cohort.stats.count,0);
 assert.equal(cohort.quality.rejected,1);
 const bad=analyzeResearchRun(run([],{fills:[fill("b","BUY",base),fill("c","CLOSE",base+60_000,NaN)]}),now);
 assert.equal(bad.stats.count,0);
});
test("additional cost stress applies to both legs ON TOP of recorded net result",()=>{
 const cohort=analyzeResearchRun(run([2,-1]),now);
 const stressed=researchCostStress(cohort,100);
 assert.ok(stressed);
 assert.equal(stressed.sourceCount,2);
 assert.ok(Math.abs(stressed.baselineUsd-1)<1e-9);
 assert.ok(Math.abs(stressed.stressedUsd-(1-2*(100+101)*.01))<1e-8);
 assert.equal(stressed.changesSign,true);
 assert.equal(researchCostStress(cohort,-1),null);
 assert.equal(researchCostStress(cohort,101),null);
 assert.ok(Math.abs(researchCostStress(cohort,0).stressedUsd-1)<1e-8);
});
test("closed-fill maximum drawdown is NOT portfolio mark-to-market",()=>{
 const cohort=analyzeResearchRun(run([2,-4,-1,5]),now);
 assert.equal(cohort.stats.maxClosedDrawdownUsd,5);
 assert.equal(cohort.stats.sumUsd,2);
});
test("distribution is exhaustive, no missing records or synthetic frequencies",()=>{
 const cohort=analyzeResearchRun(run([1,-2,0,3]),now);
 const bins=distributionOfTradeReturns(cohort.trades);
 assert.equal(bins.length,8);
 assert.equal(bins.reduce((s,b)=>s+b.count,0),4);
 assert.equal(bins.filter(x=>x.count>0).length>=2,true);
});
test("cross-asset, zero sample and disjoint date windows block direct comparability",()=>{
 const x=analyzeResearchRun(run([1,2,1,1]),now);
 const y=analyzeResearchRun(run([1,1,1,1],{id:"run2",strategy:"BREAKOUT"}),now);
 assert.equal(sharedResearchEligibility([x,y]).aligned,true);
 assert.equal(sharedResearchEligibility([x,{...y,symbol:"ETH"}]).reason,"DIFFERENT_ASSETS");
 assert.equal(sharedResearchEligibility([x,analyzeResearchRun(run([],{id:"empty"}),now)]).reason,"MISSING_CLOSED_TRADES");
 assert.equal(sharedResearchEligibility([x,{...y,quality:{...y.quality,earliest:now+60000,latest:now+120000}}]).reason,"NON_OVERLAPPING_WINDOWS");
});
test("canonical black Research tab uses only existing authenticated server runs",()=>{
 const component=readFileSync(new URL("../src/components/agent/paper-research-lab.tsx",import.meta.url),"utf8");
 const route=readFileSync(new URL("../src/components/agent/server-paper-lab.tsx",import.meta.url),"utf8");
 assert.match(route,/workspace==="research"/);
 assert.match(route,/PaperResearchLab key=\{ownerEpoch\} runs=\{runs\}/);
 assert.match(route,/veto_paper_lab_dashboard/);
 assert.match(component,/LATER-PERIOD CHECK AVAILABLE — NOT VERIFIED ALPHA/);
 assert.match(component,/NOT A PERFORMANCE LEADERBOARD/);
 assert.match(component,/Record(ed|ing) FILLS|RECORDED FILLS/);
 assert.doesNotMatch(component,/Math\.random\(|placeOrder|apiSecret|createOrder|blue-steel|data-paper-theme/);
});
