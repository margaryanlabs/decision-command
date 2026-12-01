import test from "node:test";
import assert from "node:assert/strict";
import {assessFinancialUncertainty} from "../src/domain/veto-uncertainty-research.ts";
import {pilotCryptoInstrument} from "../src/domain/veto-crypto-research.ts";
import {projectFinancialContext} from "../src/domain/veto-financial-context.ts";
import {buildFinancialWorld} from "../src/domain/veto-financial-world.ts";
const end=Date.parse("2026-12-01T12:00:00Z"),cutoff=end+60000,available=end+1000,H=3600000;
const context=(s,h)=>{const i=pilotCryptoInstrument(s);return projectFinancialContext(i,cutoff,{instrumentId:i.id,source:"binance_us_spot_klines",evidenceId:h.repeat(64),observedMs:end,availableMs:available,interval:"1h",observationKind:"CLOSED_BAR"},{source:"binance_us_spot_klines",allowed:true,maxAgeMs:2*H})};
const ctx=context("BTCUSDT","a"),world=buildFinancialWorld(cutoff,[ctx,context("ETHUSDT","b"),context("SOLUSDT","c")],null);
const scope={instrument:"BTCUSDT",venue:"binance_us",market_type:"spot",quote:"USDT",timeframe:"1h"};
const base={state:"OBSERVED",context:scope,evidence_id:"a".repeat(64),artifact_id:"d".repeat(64),observed_ms:end,available_ms:available};
function reply(conflict){
 const direction=conflict?"DOWN":"UP";
 return {version:"contextual-agent-v1",answer:"fixture",mode:"RULE_BASED",decision:"WAIT",quality_claim:"NOT_ESTABLISHED",grants_execution_authority:false,evidence:[
 {tool:"market",payload:{...base,decision:"WAIT",alignment:conflict?"CONFLICT":"ALIGNED",facts:{close:100,return_1h_pct:1,return_24h_pct:2,last_complete_4h_return_pct:conflict?-1:1,last_complete_4h_end_ms:end,range_low_24h:90,range_high_24h:110}}},
 {tool:"challenge",payload:{...base,decision:"WAIT",risk_authority:false,hypothesis:{status:"UNPROVEN",direction:"UP"},reasoning:{version:"financial-reasoning-v1",scope,evidence_id:base.evidence_id,observed_ms:end,as_of_ms:cutoff,
 facts:{direction_1h:"UP",direction_4h:direction,direction_24h:"UP"},contradictions:conflict?["FOUR_HOUR_VS_DAILY"]:[],conclusion:conflict?"DIRECTION_CONFLICT":"DIRECTIONAL_OBSERVATION_ONLY",
 missing:["VALIDATED_EDGE","CALIBRATED_PROBABILITY","EXECUTION_COSTS","RISK_MANDATE","CAUSAL_EVIDENCE"],alternative_scenarios:["UP_FIRST","DOWN_FIRST","NO_EXIT"],
 evidence_sufficiency:"DESCRIPTIVE_ONLY",independent_directional_sources:1,probability:null,expected_value:null,decision:"WAIT",grants_execution_authority:false}}}]};
}
const window=(h,c)=>({hours:h,samples:h,start_ms:end-h*H,end_ms:end,left_return_pct:2,right_return_pct:1,relative_return_pp:1,correlation:c,direction_agreement:.5});
const pair=(s,h,c)=>({left:"BTCUSDT",right:s,left_evidence_id:base.evidence_id,right_evidence_id:h.repeat(64),left_available_ms:available,right_available_ms:available,windows:[window(24,c),window(48,c)]});
const cross={version:"cross-market-v1",anchor:"BTCUSDT",observed_ms:end,as_of_ms:cutoff,venue:"binance_us",market_type:"spot",quote:"USDT",timeframe:"1h",decision:"WAIT",causal_attribution:false,used_for_hypothesis:false,grants_execution_authority:false,pairs:[pair("ETHUSDT","b",.7),pair("SOLUSDT","c",.9)]};
test("agreement and two peers do not create prediction confidence",()=>{
 const r=assessFinancialUncertainty(ctx,world,reply(false),cross);
 assert.equal(r.state,"DESCRIPTIVE_ONLY");assert.deepEqual(r.issues,["SINGLE_DIRECTIONAL_SOURCE","UNCALIBRATED"]);
 assert.equal(r.contextPeerCount,2);assert.equal(r.independentDirectionalSources,1);assert.equal(r.probability,null);assert.equal(r.confidenceScore,null);assert.equal(r.expectedValue,null);assert.equal(r.authorizesTrade,false);assert.equal(r.decision,"WAIT");
});
test("contradictions and missing peer evidence are separate limitations",()=>{
 const r=assessFinancialUncertainty(ctx,world,reply(true));
 assert.equal(r.state,"DESCRIPTIVE_CONFLICT");assert.ok(r.issues.includes("DIRECTION_DISAGREEMENT"));assert.ok(r.issues.includes("PEER_CONTEXT_INCOMPLETE"));assert.equal(r.missingForPrediction.length,5);
 const q=assessFinancialUncertainty(ctx,{...world,state:"PARTIAL"},reply(false),{...cross,pairs:[pair("ETHUSDT","b",null)]});
 assert.ok(q.issues.includes("WORLD_CONTEXT_PARTIAL"));assert.ok(q.issues.includes("PEER_CORRELATION_UNDEFINED"));assert.equal(q.contextPeerCount,1);
});
test("stale or invalid reasoning fails closed rather than assigning a score",()=>{
 const r=assessFinancialUncertainty({...ctx,dataState:"STALE"},world,reply(false),cross);
 assert.equal(r.state,"UNAVAILABLE");assert.ok(r.issues.includes("STALE_CONTEXT"));assert.equal(r.receiptId,null);assert.equal(r.independentDirectionalSources,0);
 const invalid=reply(false);invalid.evidence[1].payload.reasoning.probability=.99;
 const q=assessFinancialUncertainty(ctx,world,invalid,cross);
 assert.equal(q.state,"UNAVAILABLE");assert.equal(q.confidenceScore,null);assert.ok(q.issues.includes("REASONING_UNAVAILABLE"));
});
