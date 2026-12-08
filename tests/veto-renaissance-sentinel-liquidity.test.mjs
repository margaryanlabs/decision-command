import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {observeSentinelLiquidity} from '../src/domain/veto-sentinel-liquidity.mjs';
const now=1796774400000,level=(px,sz='1')=>({px:String(px),sz,n:1});
const book=()=>({coin:'BTC',time:now-100,levels:[[level(99.99,'2'),level(99.9),level(99.7)],[level(100.01),level(100.1),level(100.3)]]});
const obs=(b=book(),symbol='BTC',at=now)=>observeSentinelLiquidity(JSON.stringify(b),symbol,now-200,now,at);
test('spread, 25bps band notional, imbalance and receipt from full visible band',()=>{
 const r=obs(),v=r.observation;assert.equal(r.status,'OBSERVED');assert.equal(r.reason,'DESCRIPTIVE_ONLY');assert.ok(Math.abs(v.metrics.spreadBps-2)<1e-9);assert.equal(v.metrics.nearTouchBidQuote,99.99*2+99.9);assert.equal(v.metrics.nearTouchAskQuote,100.01+100.1);assert.ok(Math.abs(v.metrics.depthImbalance-(v.bid.visibleQuote-v.ask.visibleQuote)/(v.bid.visibleQuote+v.ask.visibleQuote))<1e-12);assert.equal(v.bandBps,25);assert.equal(r.admission,'NOT_ADMITTED');assert.equal(r.tradeAuthorized,false);assert.equal(r.score,null);const {receiptSha256,...body}=v;assert.equal(receiptSha256,createHash('sha256').update(JSON.stringify(body)).digest('hex'));assert.equal(v.decodedTextSha256,createHash('sha256').update(JSON.stringify(book())).digest('hex'));
});
test('truncated one-sided coverage suppresses incomplete metric and imbalance',()=>{
 const b=book();b.levels[0].pop();const r=obs(b);assert.equal(r.reason,'TRUNCATED_BAND');assert.equal(r.observation.bid.bandCovered,false);assert.ok(r.observation.bid.visibleQuote>0);assert.equal(r.observation.metrics.nearTouchBidQuote,null);assert.ok(r.observation.metrics.nearTouchAskQuote>0);assert.equal(r.observation.metrics.depthImbalance,null);
});
test('wide spread yields zero in-band notional and undefined imbalance',()=>{
 const b=book();b.levels=[[level(99)],[level(101)]];const r=obs(b);assert.equal(r.observation.metrics.nearTouchBidQuote,0);assert.equal(r.observation.metrics.nearTouchAskQuote,0);assert.equal(r.observation.metrics.depthImbalance,null);
});
test('strict order, crossed, duplicate, invalid numeric and bounded levels rejected',()=>{
 for(const levels of [[[level(100.02)],[level(100.01)]],[[level(100)],[level(100)]],[[level(99),level(99)],[level(101)]],[[level(98),level(99)],[level(101)]],[[level(99)],[level(101),level(100)]],[[level(99,'0')],[level(101)]],[[level(99,'1e9')],[level(101)]],[[{...level(99),n:0}],[level(101)]],[[],[level(101)]],[Array.from({length:21},(_,i)=>level(99-i)),[level(101)]]])assert.equal(obs({...book(),levels}).observation,null);
});
test('stale/future/identity and invalid acquisition fail closed',()=>{
 assert.equal(obs({...book(),time:now-15001}).observation,null);assert.equal(obs({...book(),time:now+1}).observation,null);assert.equal(obs(book(),'ETH').observation,null);assert.equal(obs(book(),'BTC',now+15001).observation,null);assert.equal(observeSentinelLiquidity('bad','BTC',now-1,now,now).observation,null);assert.equal(observeSentinelLiquidity(JSON.stringify(book()),'BTC',now-6501,now,now).observation,null);
});
