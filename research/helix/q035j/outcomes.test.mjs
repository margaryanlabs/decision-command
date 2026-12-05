import {mkdtempSync,mkdirSync,rmSync,readFileSync,writeFileSync,unlinkSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {appendSynthetic} from '../q035i/journal.mjs';
import {audit,appendSyntheticOutcome} from './outcomes.mjs';
const D=86400000,T=Date.UTC(2026,11,1),X=T+3*D,S=['BCHUSDT','DOGEUSDT','NEARUSDT'];
function rows(t=T){return S.map(symbol=>{const make=asset=>Array.from({length:32},(_,i)=>{const ts=t-(33-i)*D,k=(ts-T)/D+33,c=100*Math.exp((asset?.001*k:0)+(k%2?.001:0)+(asset&&k>=31?.1:0));return [ts,c,c,c,c,1,ts+D-1,asset&&k===31?200:100]});return {symbol,status:'INPUT',input:{symbol,contextSymbol:'BTCUSDT',t,asset:make(true),btc:make(false)}}})}
function receipt(){return {status:'SETTLED',reason:null,data:{entryOpen:100,exitOpen:110,priceHash:'a'.repeat(64),scheduleHash:'b'.repeat(64),fundingHash:'c'.repeat(64),expectedTimes:[T+1,X],funding:[{t:T+1,rate:.001,mark:100},{t:X,rate:.001,mark:110}]}}}
function use(fn){const root=mkdtempSync(join(tmpdir(),'helix-q035j-')),d=join(root,'d'),o=join(root,'o');mkdirSync(d);mkdirSync(o);try{fn(d,o)}finally{rmSync(root,{recursive:true,force:true})}}
const seed=d=>appendSynthetic(d,rows(),T-1);
test('empty due coverage',()=>use((d,o)=>{const a=audit(d,o,T);assert.equal(a.missingDays,1);assert.equal(a.missingOutcomes,0)}));
test('three decisions and exact economics',()=>use((d,o)=>{seed(d);const a=appendSyntheticOutcome(d,o,X,receipt());assert.equal(a.outcome.count,1);assert.equal(a.results[0].symbol,S[0]);assert.ok(Math.abs(a.results[0].outcomes[25].candidate.net-926.5)<1e-8);assert.equal(a.results[0].outcomes[25].cash.net,0)}));
test('three due outcomes, no silent disappearance',()=>use((d,o)=>{seed(d);appendSyntheticOutcome(d,o,X,receipt());const a=audit(d,o,X+D);assert.equal(a.dueOutcomes,3);assert.equal(a.missingOutcomes,2);assert.equal(a.missingDays,4)}));
test('reject premature outcome',()=>use((d,o)=>{seed(d);assert.throws(()=>appendSyntheticOutcome(d,o,X-1,receipt()),/NOT_DUE/)}));
test('reject late settlement without writing',()=>use((d,o)=>{seed(d);assert.throws(()=>appendSyntheticOutcome(d,o,X+D,receipt()),/SETTLED_SCHEMA/);assert.deepEqual(readdirSync(o),[])}));
test('explicit missed outcome',()=>use((d,o)=>{seed(d);const a=appendSyntheticOutcome(d,o,X+D,{status:'MISSED',reason:'synthetic outage',data:null});assert.equal(a.outcome.failed,1);assert.equal(a.results.length,0);assert.equal(a.completeLocal,false)}));
test('reject future decision record',()=>use((d,o)=>{seed(d);assert.throws(()=>audit(d,o,T-2),/DECISION_SCHEMA_OR_TIME/)}));
test('detect contradictory candle history',()=>use((d,o)=>{seed(d);const r=rows(T+D);r[0].input.asset[0][7]=101;appendSynthetic(d,r,T+D-1);assert.throws(()=>audit(d,o,T+D),/CROSS_DAY_HISTORY/)}));
test('reject outcome data hidden in decision input',()=>use((d,o)=>{const r=rows();r[0].input.futurePrice=100;appendSynthetic(d,r,T-1);assert.throws(()=>audit(d,o,T),/INPUT_SCHEMA/)}));
test('reject funding at entry and preserve actual millisecond',()=>use((d,o)=>{seed(d);const r=receipt();r.data.expectedTimes[0]=T;r.data.funding[0].t=T;assert.throws(()=>appendSyntheticOutcome(d,o,X,r),/FUNDING_TIME_MARK/);assert.deepEqual(readdirSync(o),[]);assert.equal(appendSyntheticOutcome(d,o,X,receipt()).outcome.count,1)}));
test('reject funding after exit',()=>use((d,o)=>{seed(d);const r=receipt();r.data.expectedTimes[1]=X+1;r.data.funding[1].t=X+1;assert.throws(()=>appendSyntheticOutcome(d,o,X+1,r),/FUNDING_TIME_MARK/)}));
test('reject missing mark',()=>use((d,o)=>{seed(d);const r=receipt();r.data.funding[0].mark=null;assert.throws(()=>appendSyntheticOutcome(d,o,X,r),/FUNDING_TIME_MARK/)}));
test('reject missing settlement',()=>use((d,o)=>{seed(d);const r=receipt();r.data.funding.pop();assert.throws(()=>appendSyntheticOutcome(d,o,X,r),/FUNDING_COVERAGE/)}));
test('detect altered outcome',()=>use((d,o)=>{seed(d);appendSyntheticOutcome(d,o,X,receipt());const p=join(o,'000000.json'),r=JSON.parse(readFileSync(p));r.data.exitOpen=999;writeFileSync(p,JSON.stringify(r));assert.throws(()=>audit(d,o,X),/OUTCOME_CHAIN/)}));
test('detect tail deletion with checkpoint',()=>use((d,o)=>{seed(d);const a=appendSyntheticOutcome(d,o,X,receipt());unlinkSync(join(o,'000000.json'));assert.throws(()=>audit(d,o,X,{outcome:a.outcome}),/OUTCOME_TRUNCATION/)}));
test('multiple outcomes same exit stay ordered',()=>use((d,o)=>{seed(d);for(let i=0;i<3;i++)appendSyntheticOutcome(d,o,X,receipt());const a=audit(d,o,X+D);assert.equal(a.missingOutcomes,0);assert.deepEqual(a.results.map(x=>x.symbol),S);assert.equal(a.executionAuthorized,false);assert.equal(a.holdoutActivated,false);assert.equal(a.externalSourcesVerified,false)}));
