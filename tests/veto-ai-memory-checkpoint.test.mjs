import test from "node:test";
import assert from "node:assert/strict";
import {decodeMemoryCheckpoint} from "../src/domain/veto-ai-memory-checkpoint.ts";
const obs=1800000000000,step=3600000,id="a".repeat(64),asset="BTCUSDT";
function fixture(){return {state:"OBSERVED",context:{instrument:asset,venue:"binance_us",market_type:"spot",quote:"USDT",timeframe:"1h"},quality_claim:"NOT_ESTABLISHED",evidence_id:id,artifact_id:"b".repeat(64),observed_ms:obs,available_ms:obs+100,coverage_start_ms:obs,missing_hours:0,active_count:1,resolved_now:{CONFIRMED_CONDITION:0,INVALIDATED_CONDITION:0,EXPIRED_UNRESOLVED:0,INCONCLUSIVE_GAP:0,NO_DIRECTION:0},checkpoint:{version:"memory-checkpoint-view-v1",scope:"CHECKPOINT_ONLY",historical_origins_independently_replayed:false,evidence_id:id,observed_ms:obs,previous_evidence_id:null,active:[{id:"c".repeat(64),origin_evidence_id:id,origin_ms:obs,known_at_ms:obs+10,expires_ms:obs+24*step,direction:"UP",origin_close:100,confirmation:110,invalidation:90}],resolved:[]}};}
test("checkpoint displays one active hypothesis",()=>assert.equal(decodeMemoryCheckpoint(fixture(),asset)?.activeCount,1));
for(const fault of ["scope","future","duplicate","count","threshold","replay","identity"])test("reject "+fault,()=>{const p=fixture(),c=p.checkpoint;
if(fault==="scope")p.context.instrument="SOLUSDT";
if(fault==="future")c.active[0].origin_ms+=step;
if(fault==="duplicate"){c.active.push({...c.active[0]});p.active_count++;}
if(fault==="count")p.resolved_now.CONFIRMED_CONDITION=1;
if(fault==="threshold")c.active[0].confirmation=80;
if(fault==="replay")c.historical_origins_independently_replayed=true;
if(fault==="identity")c.evidence_id="d".repeat(64);
assert.equal(decodeMemoryCheckpoint(p,asset),null);});
