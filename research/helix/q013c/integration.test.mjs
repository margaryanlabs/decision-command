import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createObservation} from '../q010f/observation.mjs';
import {admitFile} from '../q012e/admit-file.mjs';
import {select,rankSessions} from '../q012e/selector.mjs';
const symbol='BTCUSDT',session='synthetic-q013c',t=86401000;
const digest=x=>createHash('sha256').update(x).digest('hex');
const depth=(U,u,pu,E,b=[],a=[])=>({e:'depthUpdate',s:symbol,st:1,U,u,pu,E,T:E-1,b,a});
const trade=(a,T)=>({e:'aggTrade',s:symbol,st:1,a,T,E:T,p:'100.01',q:'120',m:false});
function fixture(){
 const c=createObservation(symbol,session),rows=[
 ['depth',depth(99,101,98,t-20),t-19],
 ['snapshot',{lastUpdateId:100,E:t-21,T:t-22,bids:[['99.99','300']],asks:[['100.01','100']]},t-18],
 ['aggTrade',trade(1,t),t],
 ['depth',depth(102,102,101,t+250),t+250],
 ['depth',depth(103,103,102,t+2500),t+2500],
 ['depth',depth(104,104,103,t+5250,[['99.99','0'],['100.20','300']],[['100.01','0'],['100.22','100']]),t+5250]
 ];
 const raw=rows.map(r=>{const v=c.append(...r);assert.equal(v.ok,true);return v.line;}).join('');
 const f=c.finish('DURATION_LIMIT');assert.equal(f.eligible,true);
 const manifest={schema:'helix.forward-observation.v1',symbol,session,startedAt:t-50,endedAt:t+6000,...f,bytesWritten:Buffer.byteLength(raw),sha256:digest(raw),bothSocketsOpened:true};
 return {raw,manifest};
}
function withFile(fn,mutate=x=>x){const dir=mkdtempSync(join(tmpdir(),'helix-q013c-'));try{const path=join(dir,'tape.jsonl'),v=mutate(fixture());writeFileSync(path,v.raw);writeFileSync(path+'.manifest.json',JSON.stringify(v.manifest));return fn(path,v);}finally{rmSync(dir,{recursive:true,force:true});}}
function rehash(v,raw){return {raw,manifest:{...v.manifest,sha256:digest(raw),bytes:Buffer.byteLength(raw),bytesWritten:Buffer.byteLength(raw)}};}
test('raw JSONL to native SHA256 to actual controller/replay/alpha',()=>withFile(path=>{const r=admitFile(path);assert.equal(r.ok,true);assert.equal(r.classification,'LOCAL_REPLAY_INTEGRITY_ONLY');const [a,b]=r.results;assert.equal(a.hypothesis,'FLOW_ALIGNMENT');assert.equal(a.completed,1);assert.equal(a.missing,0);assert.equal(b.signals,0);const e=a.events[0];assert.equal(e.entryAt,t+250);assert.equal(e.exitAt,t+5250);assert.equal(e.entryPrice,100.01);assert.equal(e.exitPrice,100.2);assert.ok(e.costs[1].netBps<e.costs[0].netBps);const rank=rankSessions([r],symbol,t+7000);assert.equal(rank.priorSessions,1);assert.equal(rank.ranked.length,0);const d=select([r],symbol,t+7000,null,null);assert.equal(d.status,'WAIT');assert.equal(d.liveAuthorized,false);assert.equal(d.paperAuthorized,false);}));
test('raw byte tampering rejected before replay',()=>withFile(path=>assert.equal(admitFile(path).reason,'HASH_OR_BYTES'),v=>({...v,raw:v.raw.replace('100.20','100.30')})));
test('valid new hash cannot conceal sequence gap',()=>withFile(path=>assert.equal(admitFile(path).reason,'CONTROLLER_REPLAY_VETO'),v=>rehash(v,v.raw.replace('"pu":103','"pu":999'))));
test('valid new hash cannot conceal market identity mismatch',()=>withFile(path=>assert.equal(admitFile(path).reason,'CONTROLLER_RECORD_VETO'),v=>rehash(v,v.raw.replace('"st":1','"st":2'))));
test('quarantined transport cannot be admitted',()=>withFile(path=>assert.equal(admitFile(path).reason,'MANIFEST_VETO'),v=>({...v,manifest:{...v.manifest,bothSocketsOpened:false}})));
test('duplicate receipt cannot increase sample',()=>withFile(path=>{const r=admitFile(path);assert.equal(select([r,r],symbol,t+7000,null,null).reason,'REGISTRY_VETO');}));
