import test from "node:test";
import assert from "node:assert/strict";
import {readRegime,readScenario,readReasoning} from "../src/domain/veto-ai-research-visuals.ts";
const obs=1800000000000,asset="BTCUSDT",id="a".repeat(64);
const base={state:"OBSERVED",context:{instrument:asset,venue:"binance_us",market_type:"spot",timeframe:"1h",quote:"USDT"},evidence_id:id,artifact_id:"b".repeat(64),observed_ms:obs,available_ms:obs+1000,decision:"WAIT"};
const market={...base,facts:{close:100,range_low_24h:90,range_high_24h:110,return_24h_pct:1,realized_hourly_log_volatility_24h_pct:2},market_regime:{version:"closed-bar-regime-v1",evidence_id:id,observed_ms:obs,decision:"WAIT",grants_execution_authority:false,liquidity_status:"NOT_MEASURED",trend:"TREND_UP",structure:"HIGHER_HIGH_HIGHER_LOW",volatility_state:"EXPANDING",current_hourly_vol_pct:2,previous_hourly_vol_pct:1,efficiency_24h:.7,volatility_ratio:2}};
const condition=(operator,threshold)=>({metric:"closed_price",operator,threshold});
const challenge={...base,risk_authority:false,hypothesis:{kind:"DIRECTIONAL_CONTINUATION",direction:"UP",status:"UNPROVEN",confirmation:condition(">",110),invalidation:condition("<",90),expires_ms:obs+24*3600000},assessment:{version:"research-challenge-v1",evidence_id:id,decision:"WAIT",grants_execution_authority:false,risk_firewall_status:"NOT_EVALUATED",probability:null,expected_value:null,primary_direction:"UP",range_condition:{low:90,high:110,inclusive:true},alternatives:[{direction:"DOWN",condition:condition("<",90),status:"UNPROVEN"}]}};
test("verified regime",()=>assert.equal(readRegime(market,asset)?.volatilityState,"EXPANDING"));
test("regime rejects scope",()=>assert.equal(readRegime(market,"ETHUSDT"),null));
test("regime rejects inconsistent volatility",()=>assert.equal(readRegime({...market,market_regime:{...market.market_regime,volatility_state:"CONTRACTING"}},asset),null));
test("scenario matches market",()=>assert.equal(readScenario(challenge,market,asset)?.confirmation?.price,110));
test("scenario rejects different observation",()=>assert.equal(readScenario(challenge,{...market,artifact_id:"c".repeat(64)},asset),null));
test("scenario rejects threshold tamper",()=>assert.equal(readScenario({...challenge,hypothesis:{...challenge.hypothesis,confirmation:condition(">",120)}},market,asset),null));
test("scenario rejects forecast claim",()=>assert.equal(readScenario({...challenge,assessment:{...challenge.assessment,probability:.9}},market,asset),null));
test("scenario-only response",()=>assert.equal(readScenario(challenge,undefined,asset)?.alternatives.length,1));

const reasoningMarket={...market,facts:{...market.facts,return_1h_pct:-.4,last_complete_4h_return_pct:0}};
const reasoningChallenge={...challenge,reasoning:{version:"financial-reasoning-v1",scope:base.context,evidence_id:id,observed_ms:obs,as_of_ms:obs+2000,
 facts:{direction_1h:"DOWN",direction_4h:"FLAT",direction_24h:"UP",regime:"TREND_UP"},
 contradictions:["FOUR_HOUR_VS_DAILY","HOURLY_VS_DAILY"],conclusion:"DIRECTION_CONFLICT",independent_directional_sources:1,
 alternative_scenarios:["UP_FIRST","DOWN_FIRST","NO_EXIT"],missing:["VALIDATED_EDGE","CALIBRATED_PROBABILITY","EXECUTION_COSTS","RISK_MANDATE","CAUSAL_EVIDENCE"],
 evidence_sufficiency:"DESCRIPTIVE_ONLY",probability:null,expected_value:null,decision:"WAIT",grants_execution_authority:false}};
test("reasoning view binds opposing and neutral directions to one observation",()=>{
 const view=readReasoning(reasoningChallenge,reasoningMarket,asset);
 assert.ok(view);
 assert.deepEqual([view.hourly,view.fourHour,view.daily],["DOWN","FLAT","UP"]);
 assert.deepEqual(view.conflicts,["FOUR_HOUR_VS_DAILY","HOURLY_VS_DAILY"]);
 assert.equal(view.conclusion,"DIRECTION_CONFLICT");
 assert.equal(view.historical,false);
 assert.equal(readReasoning(reasoningChallenge,undefined,asset)?.conclusion,"DIRECTION_CONFLICT");
});
test("reasoning view preserves historical status",()=>{
 const historic={...reasoningChallenge,state:"HISTORICAL_STALE"};
 assert.equal(readReasoning(historic,{...reasoningMarket,state:"HISTORICAL_STALE"},asset)?.historical,true);
 assert.equal(readReasoning(historic,reasoningMarket,asset),null);
});
test("reasoning view rejects forged scope, authority, confidence, chronology and contradictions",()=>{
 for(const change of [
  {evidence_id:"c".repeat(64)},{scope:{...base.context,instrument:"ETHUSDT"}},
  {probability:.99},{expected_value:10},{grants_execution_authority:true},
  {independent_directional_sources:3},{missing:[]},{as_of_ms:obs},{as_of_ms:obs+7200000},
  {contradictions:[]},{conclusion:"DIRECTIONAL_OBSERVATION_ONLY"},
  {facts:{...reasoningChallenge.reasoning.facts,direction_1h:"UP"}}
 ]){
  assert.equal(readReasoning({...reasoningChallenge,reasoning:{...reasoningChallenge.reasoning,...change}},reasoningMarket,asset),null);
 }
 assert.equal(readReasoning(reasoningChallenge,{...reasoningMarket,artifact_id:"c".repeat(64)},asset),null);
 assert.equal(readReasoning(reasoningChallenge,{...reasoningMarket,facts:{...reasoningMarket.facts,return_1h_pct:1}},asset),null);
});
