import test from "node:test";
import assert from "node:assert/strict";
import {decisionReviewState,reviewableScenario,reviewRiskNotionalCap} from "../src/domain/chart-decision-workspace.ts";
import {tradeRiskBudgetPreview} from "../src/domain/veto-trade-risk-preview.ts";
const base={replaying:false,marketReady:true,status:"READY",lastClose:1000,visibleClose:1000};
const scenario={state:"CONDITIONAL",source:"RECONSTRUCTED_CANDLE_SLICE",historicalOutcome:null,evidenceObjectId:"object-1",contextKey:"slice-1",confirmation:"TWO_FUTURE_CONSECUTIVE_CLOSES",direction:"ABOVE",trigger:100,invalidation:95};
test("current review is unavailable for historical, replay, invalid or unverified source",()=>{
 assert.equal(decisionReviewState(base),"current");
 assert.equal(decisionReviewState({...base,visibleClose:999}),"historical");
 assert.equal(decisionReviewState({...base,visibleClose:null}),"historical");
 assert.equal(decisionReviewState({...base,replaying:true}),"replay");
 assert.equal(decisionReviewState({...base,status:"STALE"}),"unavailable");
 assert.equal(decisionReviewState({...base,marketReady:false}),"unavailable");
 assert.equal(decisionReviewState({...base,lastClose:null}),"unavailable");
});
test("risk review only uses a source-bound current scenario with correct price boundaries",()=>{
 assert.equal(reviewableScenario(scenario,"slice-1"),true);
 assert.equal(reviewableScenario(scenario,"slice-2"),false);
 assert.equal(reviewableScenario({...scenario,invalidation:101},"slice-1"),false);
 assert.equal(reviewableScenario({...scenario,direction:"BELOW",invalidation:105},"slice-1"),true);
 assert.equal(reviewableScenario({...scenario,state:"ABSTAIN"},"slice-1"),false);
 assert.equal(reviewableScenario({...scenario,evidenceObjectId:null},"slice-1"),false);
 assert.equal(reviewableScenario({...scenario,historicalOutcome:"WIN"},"slice-1"),false);
 assert.equal(reviewableScenario({...scenario,source:"OTHER"},"slice-1"),false);
 assert.equal(reviewableScenario({...scenario,trigger:NaN},"slice-1"),false);
});
test("cash spot preview cannot assume leveraged equity or inventory",()=>{
 assert.equal(reviewRiskNotionalCap(true,1000,null),1000);
 assert.equal(reviewRiskNotionalCap(true,1000,5000),1000);
 assert.equal(reviewRiskNotionalCap(true,1000,400),400);
 assert.equal(reviewRiskNotionalCap(false,1000,5000),5000);
 assert.equal(reviewRiskNotionalCap(false,1000,null),null);
 assert.equal(reviewRiskNotionalCap(true,1000,-1),null);
 assert.equal(reviewRiskNotionalCap(true,NaN,null),null);
 const preview=tradeRiskBudgetPreview({side:"LONG",entry:100,stop:99,accountEquityUsd:1000,riskBudgetPct:2,maxNotionalUsd:reviewRiskNotionalCap(true,1000,null),estimatedRoundTripCostPct:0.2});
 assert.equal(preview.hypotheticalNotionalCeilingUsd,1000);
 assert.equal(preview.authorizesTrade,false);
});
