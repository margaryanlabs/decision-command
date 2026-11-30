import test from "node:test";
import assert from "node:assert/strict";
import {analyzePersonalDecision} from "../src/domain/veto-pcc-decision-autopsy.ts";
const anchor=Date.parse("2026-11-01T00:00:00Z"),horizon=anchor+12*3600000,id="11111111-1111-4111-8111-111111111111",iso=x=>new Date(x).toISOString(),hash="a".repeat(64);
const p={kind:"VETO_CHART_OWNER_EVIDENCE_V1",scope:"OWNER_CHART_PROSPECTIVE_ONLY",receiptId:id,symbol:"BTC",interval:"1h",recordedAt:iso(anchor+1000),observedCloseAt:iso(anchor),observedPrice:100,source:"Hyperliquid/candleSnapshot",methodology:"veto-market-memory/1.0",horizonBars:12,receiptSha256:hash,sourceSha256:hash,receiptIntegrityVerified:true,outcomeState:"PENDING",hypotheses:[{direction:"bullish",trigger:110,invalidation:90,lower:null,upper:null,evidenceIds:["source"],outcome:null}],institutionalLink:{state:"NOT_CONNECTED",decisionId:null},independentlyAttested:false,tradingReturnsMeasured:false,authorizesTrade:false};
const observed=result=>({...p,outcomeState:"OBSERVED",hypotheses:[{...p.hypotheses[0],outcome:{result,at:iso(horizon),observationSha256:hash}}]});
test("pending vs elapsed horizon without inventing an outcome",()=>{
 assert.equal(analyzePersonalDecision(p,id,anchor+2000).rows[0].finding,"AWAITING_HORIZON");
 assert.equal(analyzePersonalDecision(p,id,horizon).rows[0].finding,"ASSESSMENT_REQUIRED");
});
test("preserve ordered observed outcomes and limits",()=>{
 for(const [outcome,finding] of [["TRIGGERED","TRIGGER_OBSERVED"],["TRIGGERED_THEN_INVALIDATED","TRIGGER_THEN_INVALIDATION"],["INVALIDATED_BEFORE_TRIGGER","INVALIDATION_FIRST"],["NOT_TRIGGERED","NO_TRIGGER"],["CENSORED","INSUFFICIENT_EVIDENCE"]]){
  const result=analyzePersonalDecision(observed(outcome),id,horizon);assert.equal(result.rows[0].finding,finding);assert.equal(result.behaviorInferred,false);assert.equal(result.authorizesTrade,false);
 }
});
test("foreign receipt, future observation and off-horizon evidence withheld",()=>{
 assert.equal(analyzePersonalDecision(p,"22222222-2222-4222-8222-222222222222",horizon),null);
 assert.equal(analyzePersonalDecision(observed("TRIGGERED"),id,horizon-1),null);
 assert.equal(analyzePersonalDecision(p,id,anchor),null);
 const late=observed("TRIGGERED");late.hypotheses[0].outcome.at=iso(horizon+1);assert.equal(analyzePersonalDecision(late,id,horizon+2),null);
});
