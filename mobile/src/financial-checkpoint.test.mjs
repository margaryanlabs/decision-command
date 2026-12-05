import test from 'node:test';
import assert from 'node:assert/strict';
import {projectFinancialCheckpoint as read} from './financial-checkpoint.mjs';
const H=3600000,t=1800000000000,asset='BTCUSDT',id='a'.repeat(64),prior='b'.repeat(64);
const base={state:'OBSERVED',context:{instrument:asset,venue:'binance_us',market_type:'spot',quote:'USDT',timeframe:'1h'},evidence_id:id,artifact_id:'c'.repeat(64),observed_ms:t,available_ms:t+1000};
const market={...base,facts:{close:100}};
const active={id:'d'.repeat(64),origin_evidence_id:id,origin_ms:t,known_at_ms:t+500,expires_ms:t+24*H,direction:'UP',origin_close:100,confirmation:110,invalidation:90};
const resolved={hypothesis_id:'e'.repeat(64),origin_evidence_id:prior,origin_ms:t-H,expires_ms:t+23*H,direction:'DOWN',status:'INVALIDATED_CONDITION',evaluation_evidence_id:id,evaluated_ms:t,observed_close:100,return_pct:2};
const counts={CONFIRMED_CONDITION:0,INVALIDATED_CONDITION:1,EXPIRED_UNRESOLVED:0,INCONCLUSIVE_GAP:0,NO_DIRECTION:0};
const checkpoint={version:'memory-checkpoint-view-v1',scope:'CHECKPOINT_ONLY',historical_origins_independently_replayed:false,evidence_id:id,observed_ms:t,previous_evidence_id:prior,active:[active],resolved:[resolved]};
const memory={...base,quality_claim:'NOT_ESTABLISHED',coverage_start_ms:t-H,missing_hours:0,active_count:1,resolved_now:counts,checkpoint};
test('shows only checkpoint outcomes and original/evaluation receipts',()=>{const v=read(memory,market,asset);assert.equal(v.active,1);assert.equal(v.resolved,1);assert.equal(v.rows[1].originEvidence,prior);assert.equal(v.rows[1].evaluationEvidence,id);assert.equal(v.rows[1].status,'INVALIDATED_CONDITION');assert.equal(v.scope,'CHECKPOINT_ONLY');assert.ok(!('return_pct' in v.rows[1]));assert.ok(read(memory,null,asset))});
test('cross asset or mismatched paired evidence fails closed',()=>{assert.equal(read(memory,market,'ETHUSDT'),null);assert.equal(read(memory,{...market,artifact_id:prior},asset),null);assert.equal(read(memory,{...market,facts:{close:101}},asset),null)});
test('duplicate or missing origin and forged counts rejected',()=>{for(const patch of [{active:[active,active]},{active:[]},{resolved:[{...resolved,evaluation_evidence_id:prior}]},{resolved:[{...resolved,origin_evidence_id:id}]}])assert.equal(read({...memory,active_count:patch.active?.length??1,checkpoint:{...checkpoint,...patch}},market,asset),null);assert.equal(read({...memory,resolved_now:{...counts,INVALIDATED_CONDITION:0}},market,asset),null)});
test('historic receipt stays historic; unsupported claims rejected',()=>{assert.equal(read({...memory,state:'HISTORICAL_STALE'},null,asset).historical,true);assert.equal(read({...memory,checkpoint:{...checkpoint,historical_origins_independently_replayed:true}},market,asset),null);assert.equal(read({...memory,quality_claim:'PROVEN'},market,asset),null)});
test('gaps and expiry cannot be presented as confirmed outcomes',()=>{const row={...resolved,origin_ms:t-2*H,expires_ms:t+22*H};const m={...memory,coverage_start_ms:t-3*H,missing_hours:1,checkpoint:{...checkpoint,resolved:[row]}};assert.equal(read(m,market,asset),null);const gap={...m,resolved_now:{...counts,INVALIDATED_CONDITION:0,INCONCLUSIVE_GAP:1},checkpoint:{...m.checkpoint,resolved:[{...row,status:'INCONCLUSIVE_GAP'}]}};assert.equal(read(gap,market,asset).rows[1].status,'INCONCLUSIVE_GAP');assert.equal(read({...memory,resolved_now:{...counts,INVALIDATED_CONDITION:0,EXPIRED_UNRESOLVED:1},checkpoint:{...checkpoint,resolved:[{...resolved,status:'EXPIRED_UNRESOLVED'}]}},market,asset),null)});
test('current active origin close must match its paired market receipt even without resolved rows',()=>{
 const m={...memory,coverage_start_ms:t,resolved_now:{...counts,INVALIDATED_CONDITION:0},checkpoint:{...checkpoint,previous_evidence_id:null,resolved:[]}};
 assert.equal(read(m,market,asset).rows[0].originClose,100);
 assert.equal(read({...m,checkpoint:{...m.checkpoint,active:[{...active,origin_close:101}]}},market,asset),null);
 assert.equal(read(m,{...market,facts:{close:101}},asset),null);
 assert.equal(read(m,null,asset).rows[0].originClose,100);
});
test('older active origin is not compared to a later market close',()=>{
 const older={...active,id:'e'.repeat(64),origin_evidence_id:prior,origin_ms:t-H,known_at_ms:t-H+500,expires_ms:t+23*H,origin_close:95};
 const m={...memory,active_count:2,resolved_now:{...counts,INVALIDATED_CONDITION:0},checkpoint:{...checkpoint,active:[older,active],resolved:[]}};
 assert.equal(read(m,market,asset).rows[1].originClose,95);
});

import {copilotResearchView} from './copilot-research-view.mjs';
import {financialAnswerReadout} from './financial-answer-readout.mjs';
test('actual CoPilot readout isolates contradictory current checkpoint while preserving valid research',()=>{
 const instrumentId='spot:binance_us:'+asset,availableMs=t+1000,cutoffMs=t+2000,receivedMs=t+3000;
 const reference={version:'received-crypto-research-v1',sourceVerification:'SERVER_REPORTED',authorizesTrade:false,receivedMs,context:{version:'financial-context-v1',authorizesTrade:false,dataState:'OBSERVED',instrument:{id:instrumentId,symbol:'BTC',kind:'crypto_spot',venue:'Binance.US Spot',currency:'USDT'},cutoffMs,observation:{instrumentId,source:'binance_us_spot_klines',interval:'1h',observationKind:'CLOSED_BAR',evidenceId:id,observedMs:t,availableMs}},research:{version:'crypto-research-v1',authorizesTrade:false,state:'OBSERVED',decision:'WAIT',instrumentId,cutoffMs,receiptId:id,artifactId:base.artifact_id,snapshot:{observedMs:t,close:100,return1h:1,return24h:2}}};
 const m={...memory,coverage_start_ms:t,resolved_now:{...counts,INVALIDATED_CONDITION:0},checkpoint:{...checkpoint,previous_evidence_id:null,resolved:[]}};
 const marketEvidence={...market,decision:'WAIT',facts:{close:100,return_1h_pct:1,return_24h_pct:2}};
 const project=(checkpointEvidence,epoch=1)=>{const reply={mode:'RULE_BASED',evidence:[{tool:'market',payload:marketEvidence},{tool:'memory',payload:checkpointEvidence}]};return copilotResearchView({scope:{venue:'hyperliquid',market_type:'perp',quote:'USD',replay:false,instrument:'BTC',base:'BTC',anchor_close_ms:t},mode:'FOLLOW',market:{snapshotEpoch:1,snapshots:{BTCUSDT:{reply,financialReference:reference,archived:false,evidenceId:id,observedMs:t}}},reference,epoch,authorized:true,now:receivedMs+1000},{financial:financialAnswerReadout,checkpoint:read})};
 assert.equal(project(m).checkpoint.active,1);
 const bad=project({...m,checkpoint:{...m.checkpoint,active:[{...active,origin_close:101}]}});
 assert.equal(bad.asset,asset);assert.equal(bad.checkpoint,null);assert.equal(bad.risk,'UNAVAILABLE');assert.equal(project(m,2),null);
});
