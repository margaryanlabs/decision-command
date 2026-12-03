import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bindFollowDraft,admittedFollowDraft} from './follow-draft.mjs';
const now=1800000060000,span=3600000,close=Math.floor((now-2000)/span)*span-1;
const chart={coin:'BTC',base:'BTC',quote:'USD',venue:'Hyperliquid',kind:'perp',state:'READY',interval:'1h',close,fetchedAt:now-1000,selected:'level',point:{id:'level',kind:'support_zone',state:'CANDIDATE',source:'Hyperliquid/candleSnapshot',symbol:'BTC',interval:'1h',asOf:close+1,confirmedAt:close,price:60000}};
const seed={id:'draft',symbol:'BTCUSDT',question:'Separate-source research',epoch:1};
test('same observation survives fresh transport receipt without changing the draft',()=>{
 const d=bindFollowDraft(seed,chart,true,now);assert.ok(d);assert.equal(admittedFollowDraft(d,{...chart,fetchedAt:now},'FOLLOW',now),d);
});
test('Point & Ask binding rejects changed or invalid object, market, interval or source',()=>{
 const d=bindFollowDraft(seed,chart,true,now);
 for(const patch of [{point:{...chart.point,price:60001}},{selected:'other'},{point:null},{coin:'ETH',base:'ETH'},{interval:'4h'},{venue:'Binance'},{state:'REPLAY'},{kind:'spot'}])assert.equal(admittedFollowDraft(d,{...chart,...patch},'FOLLOW',now),null);
});
test('general FOLLOW draft is bound to the market and cutoff, not incidental selection',()=>{
 const d=bindFollowDraft(seed,chart,false,now);assert.ok(d);assert.equal(admittedFollowDraft(d,{...chart,point:null,selected:null},'FOLLOW',now),d);
 assert.equal(admittedFollowDraft(d,{...chart,close:close+span,fetchedAt:now+span},'FOLLOW',now+span),null);
});
test('expiry and mode changes fail closed even during an AI request',()=>{
 const d=bindFollowDraft(seed,chart,true,now);
 assert.equal(admittedFollowDraft(d,chart,'FOLLOW',now+180001),null);
 assert.equal(admittedFollowDraft(d,chart,'PIN',now),null);
 assert.equal(admittedFollowDraft(d,null,'FOLLOW',now),null);
 assert.equal(bindFollowDraft(seed,{...chart,fetchedAt:null},true,now),null);
 assert.equal(bindFollowDraft({...seed,symbol:'ETHUSDT'},chart,true,now),null);
});
test('explicit independent or pinned drafts are not silently re-bound',()=>{
 assert.equal(admittedFollowDraft(seed,null,'INDEPENDENT',now),seed);
 assert.equal(admittedFollowDraft(seed,null,'PIN',now),seed);
 assert.equal(admittedFollowDraft({...seed,followBinding:null},chart,'FOLLOW',now),null);
});
