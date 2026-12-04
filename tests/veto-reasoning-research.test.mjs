import test from "node:test";
import assert from "node:assert/strict";
import {reconcileFinancialReasoning} from "../src/domain/veto-reasoning-research.ts";
import {pilotCryptoInstrument} from "../src/domain/veto-crypto-research.ts";
import {projectFinancialContext} from "../src/domain/veto-financial-context.ts";
import {buildFinancialWorld} from "../src/domain/veto-financial-world.ts";
const end=Date.parse("2026-12-01T12:00:00Z"),cutoff=end+60000,available=end+1000,H=3600000;
const context=(s,h)=>{const i=pilotCryptoInstrument(s);return projectFinancialContext(i,cutoff,{instrumentId:i.id,source:"binance_us_spot_klines",evidenceId:h.repeat(64),observedMs:end,availableMs:available,interval:"1h",observationKind:"CLOSED_BAR"},{source:"binance_us_spot_klines",allowed:true,maxAgeMs:2*H})};
const ctx=context("BTCUSDT","a"),world=buildFinancialWorld(cutoff,[ctx,context("ETHUSDT","b")],null);
const scope={instrument:"BTCUSDT",venue:"binance_us",market_type:"spot",quote:"USDT",timeframe:"1h"};
const base={state:"OBSERVED",context:scope,evidence_id:"a".repeat(64),artifact_id:"d".repeat(64),observed_ms:end,available_ms:available};
const reason={version:"financial-reasoning-v1",scope,evidence_id:base.evidence_id,observed_ms:end,as_of_ms:cutoff,
 facts:{direction_1h:"UP",direction_4h:"DOWN",direction_24h:"UP"},contradictions:["FOUR_HOUR_VS_DAILY"],conclusion:"DIRECTION_CONFLICT",
 missing:["VALIDATED_EDGE","CALIBRATED_PROBABILITY","EXECUTION_COSTS","RISK_MANDATE","CAUSAL_EVIDENCE"],alternative_scenarios:["UP_FIRST","DOWN_FIRST","NO_EXIT"],
 evidence_sufficiency:"DESCRIPTIVE_ONLY",independent_directional_sources:1,probability:null,expected_value:null,decision:"WAIT",grants_execution_authority:false};
const reply={version:"contextual-agent-v1",answer:"fixture",mode:"RULE_BASED",decision:"WAIT",quality_claim:"NOT_ESTABLISHED",grants_execution_authority:false,evidence:[
 {tool:"market",payload:{...base,decision:"WAIT",alignment:"CONFLICT",facts:{close:100,return_1h_pct:1,return_24h_pct:2,last_complete_4h_return_pct:-1,last_complete_4h_end_ms:end,range_low_24h:90,range_high_24h:110}}},
 {tool:"challenge",payload:{...base,decision:"WAIT",risk_authority:false,hypothesis:{status:"UNPROVEN",direction:"UP"},reasoning:reason}}]};
const changeReason=extra=>({...reply,evidence:[reply.evidence[0],{tool:"challenge",payload:{...reply.evidence[1].payload,reasoning:{...reason,...extra}}}]});
const window=h=>({hours:h,samples:h,start_ms:end-h*H,end_ms:end,left_return_pct:2,right_return_pct:1,relative_return_pp:1,correlation:.7,direction_agreement:.5});
const cross={version:"cross-market-v1",anchor:"BTCUSDT",observed_ms:end,as_of_ms:cutoff,venue:"binance_us",market_type:"spot",quote:"USDT",timeframe:"1h",decision:"WAIT",causal_attribution:false,used_for_hypothesis:false,grants_execution_authority:false,pairs:[{left:"BTCUSDT",right:"ETHUSDT",left_evidence_id:base.evidence_id,right_evidence_id:"b".repeat(64),left_available_ms:available,right_available_ms:available,windows:[window(24),window(48)]}]};
test("reconciles existing reasoning and preserves descriptive conflict",()=>{
 const r=reconcileFinancialReasoning(ctx,world,reply,cross);
 assert.equal(r.state,"DESCRIPTIVE_ONLY");assert.equal(r.conclusion,"DIRECTION_CONFLICT");assert.deepEqual(r.contradictions,["FOUR_HOUR_VS_DAILY"]);
 assert.equal(r.supplemental.length,1);assert.equal(r.independentDirectionalSources,1);assert.equal(r.probability,null);assert.equal(r.expectedValue,null);assert.equal(r.authorizesTrade,false);
});
test("rejects unsupported predictive authority, false conclusions and inconsistent facts",()=>{
 for(const extra of [{probability:.8},{expected_value:5},{independent_directional_sources:2},{missing:[]},{as_of_ms:cutoff+1},{grants_execution_authority:true}])
  assert.equal(reconcileFinancialReasoning(ctx,world,changeReason(extra)).reason,"MISSING_OR_INVALID_REASONING");
 assert.equal(reconcileFinancialReasoning(ctx,world,changeReason({contradictions:[],conclusion:"DIRECTIONAL_OBSERVATION_ONLY"})).reason,"INCONSISTENT_CONCLUSION");
 assert.equal(reconcileFinancialReasoning(ctx,world,changeReason({facts:{...reason.facts,direction_4h:"UP"}})).reason,"INCONSISTENT_FACTS");
});
test("missing world anchor and wrong cutoff cannot expose a conclusion",()=>{
 assert.equal(reconcileFinancialReasoning(ctx,{...world,instruments:world.instruments.slice(1)},reply).reason,"WORLD_RECEIPT_MISMATCH");
 assert.equal(reconcileFinancialReasoning(ctx,{...world,cutoffMs:cutoff+1},reply).reason,"INVALID_WORLD");
 assert.equal(reconcileFinancialReasoning(ctx,world,{...reply,evidence:[reply.evidence[0]]}).reason,"MISSING_OR_INVALID_REASONING");
});
test("supplemental peer return cannot contradict anchor receipt or vote on direction",()=>{
 const wrong={...cross,pairs:[{...cross.pairs[0],windows:[{...window(24),left_return_pct:3,relative_return_pp:2},window(48)]}]};
 const r=reconcileFinancialReasoning(ctx,world,reply,wrong);assert.equal(r.state,"DESCRIPTIVE_ONLY");assert.equal(r.supplemental.length,0);assert.equal(r.independentDirectionalSources,1);
});
