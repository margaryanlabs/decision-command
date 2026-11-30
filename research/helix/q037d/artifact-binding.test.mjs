import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifyArtifacts} from './artifact-binding.mjs';
const hash=body=>createHash('sha256').update(body,'utf8').digest('hex');
const t=1000000,exit=5000000,asOf=6000000;
function fixture(){const policy={sources:[{role:'price',provider:'p',root:'p-root'},{role:'schedule',provider:'s',root:'s-root'},{role:'funding',provider:'f',root:'f-root'}]},event={symbol:'TEST',t,exit,entryOpen:100,exitOpen:102,expectedTimes:[2000001],funding:[{t:2000001,rate:0.001,mark:101}]};const docs=policy.sources.map(({role,provider,root})=>({schema:'helix.source.v1',role,provider,root,symbol:'TEST',from:t-(role==='price'?0:60000),to:exit+(role==='price'?0:60000),capturedAt:exit+(role==='price'?0:60000),rows:role==='price'?[{t,open:100},{t:exit,open:102}]:role==='schedule'?[{t:2000000}]:[{t:2000001,rate:0.001,mark:101}]}));return {event,policy,docs};}
function pack(x){return x.docs.map(d=>{const body=JSON.stringify(d),h=hash(body);x.event[d.role+'Hash']=h;return {body,hash:h}});}
function run(x){return verifyArtifacts(x.event,pack(x),x.policy,asOf);}
const clean=run(fixture());assert.equal(clean.settlements,1);assert.equal(clean.executionAuthorized,false);assert.equal(clean.independentFundingCompletenessVerified,false);
const cases=[['bad provider',x=>x.docs[2].provider='other'],['same trust root',x=>{x.policy.sources[2].root='s-root';x.docs[2].root='s-root'}],['missing actual',x=>x.docs[2].rows=[]],['duplicate actual',x=>x.docs[2].rows.push(x.docs[2].rows[0])],['timestamp drift',x=>x.docs[2].rows[0].t+=60001],['entry boundary',x=>{x.docs[1].rows[0].t=t;x.docs[2].rows[0].t=t+1}],['exit boundary',x=>{x.docs[1].rows[0].t=exit;x.docs[2].rows[0].t=exit+1}],['premature capture',x=>x.docs[2].capturedAt=exit],['future capture',x=>x.docs[2].capturedAt=asOf+1],['wrong instrument',x=>x.docs[2].symbol='OTHER'],['price mismatch',x=>x.docs[0].rows[0].open=99],['outcome rate mismatch',x=>x.event.funding[0].rate=0],['coverage gap',x=>x.docs[1].from++],['unknown field',x=>x.docs[1].extra=true]];
for(const [name,mut] of cases){const x=fixture();mut(x);assert.throws(()=>run(x),undefined,name);}
const x=fixture(),a=pack(x);a[2].body+=' ';assert.throws(()=>verifyArtifacts(x.event,a,x.policy,asOf),/ARTIFACT_HASH/);
const empty=fixture();empty.docs[1].rows=[];empty.docs[2].rows=[];empty.event.expectedTimes=[];empty.event.funding=[];assert.equal(run(empty).settlements,0);
console.log('Q037D: 17 cases passed');
