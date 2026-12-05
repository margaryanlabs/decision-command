import test from 'node:test';
import assert from 'node:assert/strict';
import {projectFinancialCheckpoint as read} from './financial-checkpoint.mjs';
const H=3600000,t=1800000000000,asset='BTCUSDT',id='a'.repeat(64),prior='b'.repeat(64);
const base={state:'OBSERVED',context:{instrument:asset,venue:'binance_us',market_type:'spot',quote:'USDT',timeframe:'1h'},evidence_id:id,artifact_id:'c'.repeat(64),observed_ms:t,available_ms:t+1000};
const market={...base,decision:'WAIT',facts:{close:100,return_24h_pct:2,range_low_24h:90,range_high_24h:110}};
const active={id:'d'.repeat(64),origin_evidence_id:id,origin_ms:t,known_at_ms:t+500,expires_ms:t+24*H,direction:'UP',origin_close:100,confirmation:110,invalidation:90};
const counts={CONFIRMED_CONDITION:0,INVALIDATED_CONDITION:0,EXPIRED_UNRESOLVED:0,INCONCLUSIVE_GAP:0,NO_DIRECTION:0};
const checkpoint={version:'memory-checkpoint-view-v1',scope:'CHECKPOINT_ONLY',historical_origins_independently_replayed:false,evidence_id:id,observed_ms:t,previous_evidence_id:null,active:[active],resolved:[]};
const memory={...base,quality_claim:'NOT_ESTABLISHED',coverage_start_ms:t,missing_hours:0,active_count:1,resolved_now:counts,checkpoint};
const withActive=row=>({...memory,checkpoint:{...checkpoint,active:[row]}});
const withFacts=facts=>({...market,facts:{...market.facts,...facts}});
test('consistent UP and DOWN use the same daily direction and exact range as the challenge',()=>{
 assert.equal(read(memory,market,asset).rows[0].direction,'UP');
 const down={...active,direction:'DOWN',confirmation:90,invalidation:110};
 assert.equal(read(withActive(down),withFacts({return_24h_pct:-2}),asset).rows[0].direction,'DOWN');
 assert.equal(read(withActive(down),market,asset),null);
 assert.equal(read(memory,withFacts({return_24h_pct:-2}),asset),null);
});
test('plausible but contradictory range thresholds are withheld',()=>{
 for(const row of [{...active,confirmation:111},{...active,invalidation:89}])assert.equal(read(withActive(row),market,asset),null);
 for(const facts of [{range_low_24h:undefined},{range_high_24h:NaN},{range_low_24h:120}])assert.equal(read(memory,withFacts(facts),asset),null);
});
test('current NO_DIRECTION agrees only with a flat paired daily return',()=>{
 const flat={hypothesis_id:active.id,origin_evidence_id:id,origin_ms:t,expires_ms:t+24*H,direction:'FLAT',status:'NO_DIRECTION',evaluation_evidence_id:id,evaluated_ms:t,observed_close:100,return_pct:0};
 const m={...memory,active_count:0,resolved_now:{...counts,NO_DIRECTION:1},checkpoint:{...checkpoint,active:[],resolved:[flat]}};
 assert.equal(read(m,withFacts({return_24h_pct:0}),asset).rows[0].status,'NO_DIRECTION');
 assert.equal(read(m,market,asset),null);
 assert.equal(read(memory,withFacts({return_24h_pct:0}),asset),null);
 for(const ret of [null,NaN,'2',-100])assert.equal(read(memory,withFacts({return_24h_pct:ret}),asset),null);
});
test('older hypotheses retain their own direction and levels',()=>{
 const older={...active,id:'e'.repeat(64),origin_evidence_id:prior,origin_ms:t-H,known_at_ms:t-H+500,expires_ms:t+23*H,direction:'DOWN',origin_close:95,confirmation:80,invalidation:120};
 const m={...memory,coverage_start_ms:t-H,active_count:2,checkpoint:{...checkpoint,previous_evidence_id:prior,active:[active,older]}};
 assert.equal(read(m,market,asset).rows[1].confirmation,80);
});
test('standalone and partial paired facts preserve the existing display contract',()=>{
 assert.equal(read(memory,null,asset).rows[0].direction,'UP');
 assert.equal(read(memory,{...market,facts:{close:100}},asset).rows[0].direction,'UP');
});
