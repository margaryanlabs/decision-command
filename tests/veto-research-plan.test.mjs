import assert from "node:assert/strict";
import test from "node:test";
import {analyzeAutoChart} from "../src/domain/auto-chart-analysis.ts";
import {evaluateVetoOpportunity} from "../src/domain/veto-opportunity-scanner.ts";
import {reviewVetoResearchPlan} from "../src/domain/veto-research-plan.ts";

const SPAN=900_000;
const BASE=1_790_000_000_000;
const NOW=BASE+90*SPAN+2000;
function candles(side="LONG"){
  const rows=Array.from({length:90},(_,i)=>{
    const open=side==="LONG"?100+i*.02:150-i*.2;
    return {openTime:BASE+i*SPAN,closeTime:BASE+(i+1)*SPAN-1,
      open,high:open+.6,low:open-.5,close:open+.15,
      volume:100,trades:30};
  });
  rows[89]=side==="LONG"?
    {...rows[89],open:102.1,high:105,low:101.9,close:104.5,volume:600}:
    {...rows[89],open:131,high:131.5,low:126.8,close:127.2,volume:650};
  return rows;
}
function candidate(side="LONG",overrides={}){
  const rows=candles(side);
  const analysis=analyzeAutoChart(rows,"15m",NOW);
  return evaluateVetoOpportunity({
    instrumentId:"BTC",venue:"Hyperliquid",timeframe:"15m",
    fetchedAt:NOW-1000,asOf:NOW,replaying:false,
    sourceVerified:true,analysis,...overrides,
  });
}
const longInputs={
  referenceEntry:104.5,invalidation:102.4,
  accountEquityUsd:10_000,riskBudgetPct:1,
  estimatedRoundTripCostPct:0.1,
};

test("scanner candidates require explicitly supplied risk assumptions",()=>{
 const result=reviewVetoResearchPlan(candidate(),NOW);
 assert.equal(result.state,"NEEDS_RISK_INPUTS");
 assert.equal(result.risk,null);
 assert.equal(result.isLiveQuote,false);
 assert.equal(result.authorizesTrade,false);
 assert.equal(result.paperExecutionEnabled,false);
 assert.ok(result.evidenceKey.includes("Hyperliquid"));
 assert.ok(result.evidenceKey.includes("BTC"));
 assert.match(result.nextStep,/вход/);
});

test("risk composition reuses real position-budget math without estimating executable quotes",()=>{
 const result=reviewVetoResearchPlan(candidate(),NOW,longInputs);
 assert.equal(result.state,"PLAN_REVIEW");
 assert.equal(result.risk.kind,"VETO_HYPOTHETICAL_RISK_BUDGET");
 assert.equal(result.risk.costsIncluded,true);
 assert.equal(result.risk.source,"USER_SUPPLIED_VALUES_ONLY");
 const expected=100/(2.1/104.5+.001);
 assert.ok(Math.abs(result.risk.hypotheticalNotionalCeilingUsd-expected)<.01);
 assert.equal(result.risk.authorizesTrade,false);
 assert.equal(result.isLiveQuote,false);
 assert.equal(result.paperExecutionEnabled,false);
 assert.match(result.nextStep,/исполнимую цену/);
});

test("costs are mandatory to call a proposal reviewable",()=>{
 const {estimatedRoundTripCostPct,...withoutCosts}=longInputs;
 const result=reviewVetoResearchPlan(candidate(),NOW,withoutCosts);
 assert.equal(result.state,"NEEDS_COST_ASSUMPTION");
 assert.equal(result.risk.costsIncluded,false);
 assert.match(result.nextStep,/может быть завышен/);
});

test("short-side invalidation must be above entry and shares the same risk model",()=>{
 const short=candidate("SHORT");
 assert.equal(short.state,"CANDIDATE");
 assert.equal(short.direction,"SHORT_RESEARCH");
 const wrong=reviewVetoResearchPlan(short,NOW,longInputs);
 assert.equal(wrong.state,"INVALID_RISK_INPUTS");
 assert.equal(wrong.risk,null);
 const valid=reviewVetoResearchPlan(short,NOW,{
   ...longInputs,referenceEntry:127.2,invalidation:130.5,
 });
 assert.equal(valid.state,"PLAN_REVIEW");
 assert.equal(valid.risk.side,"SHORT");
 assert.equal(valid.risk.authorizesTrade,false);
});

test("WAIT or unavailable research cannot be promoted by adding capital",()=>{
 const unverified=candidate("LONG",{sourceVerified:false});
 const off=reviewVetoResearchPlan(unverified,NOW,longInputs);
 assert.equal(off.state,"BLOCKED_SOURCE");
 assert.equal(off.risk,null);
 const lowVolume=candles();
 lowVolume[89]={...lowVolume[89],volume:40};
 const analysis=analyzeAutoChart(lowVolume,"15m",NOW);
 const wait=evaluateVetoOpportunity({
   instrumentId:"BTC",venue:"Hyperliquid",timeframe:"15m",
   fetchedAt:NOW-1000,asOf:NOW,replaying:false,
   sourceVerified:true,analysis,
 });
 const hold=reviewVetoResearchPlan(wait,NOW,longInputs,"en");
 assert.equal(hold.state,"WAIT");
 assert.equal(hold.risk,null);
 assert.match(hold.headline,/not confirmed/);
});

test("stale or forged source receipt blocks all risk plans",()=>{
 const valid=candidate();
 const source=valid.evidence;
 for(const forged of [
   {...valid,evidence:{...source,sourceFetchedAt:NOW-130_000}},
   {...valid,evidence:{...source,lastCloseTime:NOW+10_000}},
   {...valid,evidence:{...source,lastClose:0}},
   // A fresh API receipt cannot revive a 3-hour-old closed bar.
   {...valid,evidence:{...source,lastCloseTime:NOW-3*60*60*1000}},
   {...valid,instrumentId:"BINANCE:UNKNOWN:BTCUSDT"},
   {...valid,direction:null},
 ]){
   const blocked=reviewVetoResearchPlan(forged,NOW,longInputs);
   assert.equal(blocked.state,"BLOCKED_SOURCE");
   assert.equal(blocked.risk,null);
 }
 const tooOld=reviewVetoResearchPlan(valid,NOW+121_000,longInputs);
 assert.equal(tooOld.state,"BLOCKED_SOURCE");
});

test("invalid or excessive risk values cannot manufacture a viable plan",()=>{
 for(const input of [
   {...longInputs,riskBudgetPct:101},
   {...longInputs,accountEquityUsd:0},
   {...longInputs,referenceEntry:-1},
   {...longInputs,invalidation:110},
   {...longInputs,estimatedRoundTripCostPct:50},
   {...longInputs,maxNotionalUsd:-1},
 ]){
   const result=reviewVetoResearchPlan(candidate(),NOW,input);
   assert.equal(result.state,"INVALID_RISK_INPUTS");
   assert.equal(result.risk,null);
 }
});

test("research plan does not serialize an order, probability or fabricated PNL",()=>{
 const result=reviewVetoResearchPlan(candidate(),NOW,longInputs,"en");
 assert.equal(result.authorizesTrade,false);
 const serialized=JSON.stringify(result);
 assert.ok(!serialized.includes('"order":'));
 assert.ok(!serialized.includes('"winProbability":'));
 assert.ok(!serialized.includes('"expectedPnL":'));
 assert.ok(!serialized.includes('"executionPrice":'));
 assert.match(result.warning,/not a trade signal or profit forecast/);
});
