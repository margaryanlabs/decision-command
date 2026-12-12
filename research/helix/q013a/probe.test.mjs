import {test} from 'node:test';
import assert from 'node:assert/strict';
import {probe} from './probe.mjs';
function mock(statuses){return class extends EventTarget{constructor(url){super();const s=statuses[url.includes('/public/')?0:1];if(s==='THROW')throw Error('constructor');if(s!=='TIMEOUT')queueMicrotask(()=>this.dispatchEvent(new Event(s==='OPEN'?'open':s==='ERROR'?'error':'close')));}close(){}};}
test('both handshakes required',async()=>{const r=await probe({Socket:mock(['OPEN','OPEN']),timeoutMs:10});assert.equal(r.exitCode,0);assert.equal(r.bothSocketsOpened,true);assert.equal(r.forwardDatasetCollected,false);assert.equal(r.paperAuthorized,false);assert.equal(r.liveAuthorized,false);});
test('one failure is nonzero',async()=>{const r=await probe({Socket:mock(['OPEN','ERROR']),timeoutMs:10});assert.equal(r.exitCode,2);assert.equal(r.bothSocketsOpened,false);assert.equal(r.results[1].status,'ERROR');});
test('timeout fails closed',async()=>{const r=await probe({Socket:mock(['TIMEOUT','OPEN']),timeoutMs:5});assert.equal(r.exitCode,2);assert.equal(r.results[0].status,'TIMEOUT');});
test('constructor failure fails closed',async()=>{const r=await probe({Socket:mock(['THROW','OPEN']),timeoutMs:10});assert.equal(r.exitCode,2);assert.equal(r.results[0].detail,'constructor');});
test('early close fails closed',async()=>{const r=await probe({Socket:mock(['CLOSED','OPEN']),timeoutMs:10});assert.equal(r.exitCode,2);assert.equal(r.results[0].status,'CLOSED');});
test('invalid config rejected',async()=>{await assert.rejects(probe({Socket:mock(['OPEN','OPEN']),timeoutMs:0}),/INVALID_PROBE_CONFIG/);});
