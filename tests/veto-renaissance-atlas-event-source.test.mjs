import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {buildEyeEventSourceReport} from '../src/domain/eye-event-source-receipt.server.ts';
import {verifyEyeEventStudy,measureEyeEventStudy} from '../src/domain/eye-event-reaction.ts';
const M=60000,eventAt=Date.parse('2026-12-09T00:00:25Z'),anchor=Math.floor(eventAt/M)*M-1;
const cutoff=anchor+60*M-100,receivedAt=cutoff+500;
const id='https://example.org/release',basis='PUBLISHER_PUBLISHED';
const bars=Array.from({length:121},(_,i)=>{const T=anchor+(i-60)*M,c=100+i;return {t:T-M+1,T,o:c,h:c,l:c,c,s:'BTC',i:'1m'};});
const make=(text=JSON.stringify(bars),begin=cutoff,end=receivedAt)=>buildEyeEventSourceReport(text,'BTC',id,eventAt,basis,begin,end);
const hash=s=>createHash('sha256').update(s,'utf8').digest('hex');
test('minute close during acquisition stays excluded despite receipt arriving later',()=>{
 const v=make();assert.ok(v);assert.equal(v.status,'PARTIAL');assert.equal(v.windows[0].status,'COMPLETE');assert.equal(v.windows[1].afterPct,null);assert.equal(v.observedAt,receivedAt);assert.equal(v.sourceReceipt.cutoff,cutoff);assert.equal(v.sourceReceipt.receivedAt,receivedAt);
 assert.equal(measureEyeEventStudy(bars,'BTC',id,eventAt,basis,receivedAt).status,'OBSERVED');assert.equal(verifyEyeEventStudy(v,'BTC',id,receivedAt),v);
 const {sourceReceipt:r,...result}=v;const {receiptSha256,...body}=r;assert.equal(r.decodedTextSha256,hash(JSON.stringify(bars)));assert.equal(r.resultSha256,hash(JSON.stringify(result)));assert.equal(receiptSha256,hash(JSON.stringify(body)));assert.equal(r.rightsStatus,'UNREVIEWED');assert.equal(r.providerAttested,false);
});
test('finalization exactly at cutoff is excluded; next millisecond permits it',()=>{
 const end=anchor+60*M;assert.equal(make(JSON.stringify(bars),end,end+1).windows[1].afterPct,null);assert.equal(make(JSON.stringify(bars),end+1,end+1).status,'OBSERVED');
});
test('reject inconsistent receipt, future cutoff endpoint and claimed rights',()=>{
 const v=make(),r=v.sourceReceipt;
 for(const patch of [{cutoff:anchor+15*M},{receivedAt:receivedAt+1},{eventId:'other'},{symbol:'ETH'},{eventAt:eventAt+1},{rightsStatus:'APPROVED'},{providerAttested:true},{resultSha256:'invalid'}])assert.equal(verifyEyeEventStudy({...v,sourceReceipt:{...r,...patch}},'BTC',id,receivedAt),null);
 const full=measureEyeEventStudy(bars,'BTC',id,eventAt,basis,receivedAt);assert.equal(verifyEyeEventStudy({...full,sourceReceipt:r},'BTC',id,receivedAt),null);assert.equal(verifyEyeEventStudy(full,'BTC',id,receivedAt),full);
});
test('malformed body, mismatched instrument or interval, late response and gaps fail closed',()=>{
 for(const value of ['bad',JSON.stringify(bars.map(x=>({...x,s:'ETH'}))),JSON.stringify(bars.map(x=>({...x,i:'5m'}))),JSON.stringify([...bars,bars[0]])])assert.equal(make(value),null);
 assert.equal(make(JSON.stringify(bars),cutoff,cutoff+6501),null);assert.equal(make(JSON.stringify(bars),cutoff,cutoff-1),null);
 const gap=make(JSON.stringify(bars.filter(x=>x.T!==anchor+M)));assert.equal(gap.windows[0].afterPct,null);assert.equal(gap.windows[1].afterPct,null);
});
