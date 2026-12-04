import test from "node:test";
import assert from "node:assert/strict";
import {financialAnswerReadout,formatFinancialNumber} from "./financial-answer-readout.mjs";
import {copilotResearchView} from "./copilot-research-view.mjs";
import {readScenario} from "./shared/veto-ai-research-visuals.ts";
import {canonicalHypothesis} from "./canonical-hypothesis.mjs";
import {projectFinancialCheckpoint} from "./financial-checkpoint.mjs";
const observedMs=Date.UTC(2026,11,2,12),availableMs=observedMs+1000,cutoffMs=observedMs+2000,receivedMs=observedMs+3000,id="spot:binance_us:BTCUSDT",evidenceId="a".repeat(64),artifactId="b".repeat(64);
const snapshot={observedMs,close:100,return1h:1,return24h:-2};
const reference={version:"received-crypto-research-v1",sourceVerification:"SERVER_REPORTED",authorizesTrade:false,receivedMs,context:{version:"financial-context-v1",authorizesTrade:false,dataState:"OBSERVED",instrument:{id,symbol:"BTC",kind:"crypto_spot",venue:"Binance.US Spot",currency:"USDT"},cutoffMs,observation:{instrumentId:id,source:"binance_us_spot_klines",interval:"1h",observationKind:"CLOSED_BAR",evidenceId,observedMs,availableMs}},research:{version:"crypto-research-v1",authorizesTrade:false,state:"OBSERVED",decision:"WAIT",instrumentId:id,cutoffMs,receiptId:evidenceId,artifactId,snapshot}};
const market={state:"OBSERVED",decision:"WAIT",context:{instrument:"BTCUSDT",venue:"binance_us",market_type:"spot",timeframe:"1h",quote:"USDT"},evidence_id:evidenceId,artifact_id:artifactId,observed_ms:observedMs,available_ms:availableMs,facts:{close:100,return_1h_pct:1,return_24h_pct:-2}};
const reply={evidence:[{tool:"market",payload:market}]};
const read=(r=reference,a="BTCUSDT",p=reply)=>financialAnswerReadout(r,a,p);
test("readout binds facts to the exact current-turn receipt",()=>{const r=read();assert.equal(r.close,100);assert.equal(r.return24h,-2);assert.equal(r.receiptId,evidenceId);assert.equal(r.observedMs,observedMs);assert.equal(r.decision,"WAIT")});
test("wrong identity, authority, timing and snapshot are rejected",()=>{assert.equal(read(reference,"ETHUSDT"),null);for(const r of [{...reference,authorizesTrade:true},{...reference,receivedMs:cutoffMs+120001},{...reference,research:{...reference.research,snapshot:{...snapshot,close:101}}},{...reference,research:{...reference.research,artifactId:"bad"}}])assert.equal(read(r),null)});
test("missing, duplicate or contradictory market evidence cannot display facts",()=>{for(const p of [{evidence:[]},{evidence:[...reply.evidence,...reply.evidence]},{evidence:[{tool:"market",payload:{...market,facts:{...market.facts,return_24h_pct:2}}}]}])assert.equal(read(reference,"BTCUSDT",p),null)});
test("locale and tiny nonzero values retain direction and precision",()=>{assert.equal(formatFinancialNumber(1.25,false,true),"+1.25%");assert.equal(formatFinancialNumber(-1.25,true,true),"-1,25%");assert.equal(formatFinancialNumber(0,false,true),"0%");assert.notEqual(formatFinancialNumber(1e-9,false),"0");assert.equal(formatFinancialNumber(NaN,false),"—")});

test("real financial readout accepts actual decoded reply shape in CoPilot",()=>{const now=receivedMs+1000;const v=copilotResearchView({scope:{venue:"hyperliquid",market_type:"perp",quote:"USD",replay:false,instrument:"BTC",base:"BTC",anchor_close_ms:observedMs},mode:"FOLLOW",market:{snapshotEpoch:1,snapshots:{BTCUSDT:{reply,financialReference:reference,archived:false,evidenceId,observedMs}}},reference,epoch:1,authorized:true,now},{financial:financialAnswerReadout});assert.equal(v.asset,"BTCUSDT");assert.equal(v.received,receivedMs);assert.equal(v.risk,"UNAVAILABLE")});

const horizon=24*3600000,paired={...market,facts:{...market.facts,range_low_24h:90,range_high_24h:110}};
const rule=(operator,threshold)=>({metric:"closed_price",operator,threshold});
const book={version:"hypothesis-book-v1",scope:market.context,book_id:"c".repeat(64),evidence_id:evidenceId,origin_ms:observedMs,known_at_ms:availableMs,expires_ms:observedMs+horizon,low:90,high:110,primary_direction:"DOWN",probability:null,expected_value:null,evidence_sufficiency:"DESCRIPTIVE_ONLY",decision:"WAIT",grants_execution_authority:false,scenarios:[
 {kind:"UP_FIRST",status:"UNPROVEN",preferred_by_direction_rule:false,confirmation:"FIRST_CLOSE_ABOVE_HIGH",invalidation:"FIRST_CLOSE_BELOW_LOW_OR_HORIZON_WITHOUT_EXIT"},
 {kind:"DOWN_FIRST",status:"UNPROVEN",preferred_by_direction_rule:true,confirmation:"FIRST_CLOSE_BELOW_LOW",invalidation:"FIRST_CLOSE_ABOVE_HIGH_OR_HORIZON_WITHOUT_EXIT"},
 {kind:"NO_EXIT",status:"UNPROVEN",preferred_by_direction_rule:false,confirmation:"ALL_24_CLOSES_INSIDE_INCLUSIVE_RANGE",invalidation:"FIRST_CLOSE_OUTSIDE_RANGE"}]};
const challenge={...paired,risk_authority:false,hypothesis_book:book,hypothesis:{status:"UNPROVEN",kind:"DIRECTIONAL_CONTINUATION",direction:"DOWN",expires_ms:observedMs+horizon,confirmation:rule("<",90),invalidation:rule(">",110)},assessment:{version:"research-challenge-v1",evidence_id:evidenceId,decision:"WAIT",grants_execution_authority:false,risk_firewall_status:"NOT_EVALUATED",probability:null,expected_value:null,primary_direction:"DOWN",range_condition:{low:90,high:110,inclusive:true},alternatives:[{direction:"UP",status:"UNPROVEN",condition:rule(">",110)}]}};
const memory={...paired,quality_claim:"NOT_ESTABLISHED",coverage_start_ms:observedMs,missing_hours:0,active_count:1,resolved_now:{CONFIRMED_CONDITION:0,INVALIDATED_CONDITION:0,EXPIRED_UNRESOLVED:0,INCONCLUSIVE_GAP:0,NO_DIRECTION:0},checkpoint:{version:"memory-checkpoint-view-v1",scope:"CHECKPOINT_ONLY",historical_origins_independently_replayed:false,evidence_id:evidenceId,observed_ms:observedMs,previous_evidence_id:null,active:[{id:"d".repeat(64),origin_evidence_id:evidenceId,origin_ms:observedMs,known_at_ms:availableMs,expires_ms:observedMs+horizon,direction:"DOWN",origin_close:100,confirmation:90,invalidation:110}],resolved:[]}};
const validators={financial:financialAnswerReadout,scenario:readScenario,book:canonicalHypothesis,checkpoint:projectFinancialCheckpoint};
function integrated(c=challenge,m=memory,overrides={},v=validators){
 const reply={answer:"Synthetic research fixture",mode:"RULE_BASED",evidence:[{tool:"market",payload:paired},{tool:"challenge",payload:c},{tool:"memory",payload:m}]},now=receivedMs+1000;
 return copilotResearchView({scope:{venue:"hyperliquid",market_type:"perp",quote:"USD",replay:false,instrument:"BTC",base:"BTC",anchor_close_ms:observedMs},mode:"FOLLOW",market:{snapshotEpoch:1,snapshots:{BTCUSDT:{reply,financialReference:reference,archived:false,evidenceId,observedMs}}},reference,epoch:1,authorized:true,now,...overrides},v);
}
test("actual validators admit one coherent financial receipt, book and checkpoint",()=>{
 const v=integrated();assert.equal(v.asset,"BTCUSDT");assert.equal(v.book.id,book.book_id);assert.equal(v.book.direction,"DOWN");assert.equal(v.checkpoint.active,1);assert.equal(v.checkpoint.evidenceId,evidenceId);assert.equal(v.risk,"NOT_EVALUATED");
});
test("contradictory challenge or memory evidence cannot enter CoPilot",()=>{
 const v=integrated({...challenge,artifact_id:"e".repeat(64)},{...memory,evidence_id:"f".repeat(64)});assert.equal(v.book,null);assert.equal(v.checkpoint,null);assert.equal(v.risk,"UNAVAILABLE");
 assert.equal(integrated({...challenge,hypothesis_book:{...book,grants_execution_authority:true}}).book,null);
 assert.equal(integrated(challenge,memory,{mode:"PIN"}),null);assert.equal(integrated(challenge,memory,{epoch:2}),null);
});
test("unexpected validator failure degrades only affected read-only sections",()=>{
 const fail=()=>{throw Error("fixture failure")};assert.equal(integrated(challenge,memory,{}, {...validators,financial:fail}),null);
 const v=integrated(challenge,memory,{}, {...validators,scenario:fail,checkpoint:fail});assert.equal(v.book,null);assert.equal(v.checkpoint,null);assert.equal(v.risk,"UNAVAILABLE");
 assert.equal(integrated(challenge,memory,{}, {...validators,book:fail}).checkpoint.active,1);
});
