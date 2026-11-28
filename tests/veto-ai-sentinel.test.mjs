import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import ts from "typescript";
const source=readFileSync(new URL("../src/domain/veto-ai-sentinel.ts",import.meta.url),"utf8");
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
const exports={};new Function("exports",compiled.outputText)(exports);
const {parseSnapshot,draftFor,monitoringState,CreationKey,HOUR}=exports;
const actor="11111111-1111-4111-8111-111111111111",id="22222222-2222-4222-8222-222222222222";
const t=Math.floor(1800000000000/HOUR)*HOUR,now=t+100000;
const w={id,actor,symbol:"BTCUSDT",direction:"UP",confirmation:110,invalidation:90,hours:4,
 anchor_ms:t,created_ms:now,expires_ms:t+4*HOUR,last_observed_ms:t,last_evidence_id:"a".repeat(64),last_close:100,state:"WATCHING"};
const raw={version:"sentinel-watch-v1",delivery:"IN_APP_READ_ONLY",now_ms:now,monitoring_enabled:true,
 anchor:{symbol:"BTCUSDT",observed_ms:t,evidence_id:"a".repeat(64),close_price:100},watches:[w]};
const parse=v=>parseSnapshot(v,"BTCUSDT",actor,now);
test("strict actor/scope, duplicate and corrupt receipt rejection",()=>{
 assert.equal(parse(raw).watches[0].id,id);
 for(const value of [{...raw,watches:[{...w,actor:id}]},{...raw,watches:[{...w,symbol:"ETHUSDT"}]},
  {...raw,watches:[w,w]},{...raw,watches:[{...w,last_close:NaN}]},{...raw,watches:[{...w,expires_ms:t}]},
  {...raw,anchor:{...raw.anchor,evidence_id:"bad"}},{...raw,now_ms:now+120001}])assert.equal(parse(value),null);
});
test("creation uses fresh anchor, strict thresholds and locale decimal",()=>{
 const s=parse(raw);
 assert.equal(draftFor(s,"BTCUSDT","UP","110,5","90","4",now).confirmation,110.5);
 assert.equal(draftFor(s,"BTCUSDT","DOWN","90","110","1",now).hours,1);
 for(const [c,i,h] of [["100","90","4"],["110","100","4"],["1e3","90","4"],["110","90","0"],["110","90","25"]])
  assert.equal(draftFor(s,"BTCUSDT","UP",c,i,h,now),null);
 assert.equal(draftFor(s,"BTCUSDT","UP","110","90","4",t+HOUR),null);
 assert.equal(draftFor(s,"SOLUSDT","UP","110","90","4",now),null);
});
test("disabled/overdue watches never become synthetic terminal outcomes",()=>{
 const s=parse({...raw,monitoring_enabled:false,anchor:null});
 assert.equal(monitoringState(s.watches[0],false,now),"MONITORING_DISABLED");
 assert.equal(monitoringState(s.watches[0],true,t+HOUR+180001),"DATA_OVERDUE");
 assert.equal(monitoringState({...s.watches[0],state:"CONFIRMED"},false,now),"CONFIRMED");
 assert.equal(draftFor(s,"BTCUSDT","UP","110","90","4",now),null);
});
test("idempotency key reused for same failed creation until acknowledged",()=>{
 const k=new CreationKey(),d=draftFor(parse(raw),"BTCUSDT","UP","110","90","4",now);let n=0;
 const generate=()=>String(++n);
 assert.equal(k.forDraft(d,generate),"1");assert.equal(k.forDraft({...d},generate),"1");
 assert.equal(k.forDraft({...d,hours:5},generate),"2");k.clear();assert.equal(k.forDraft(d,generate),"3");
});
