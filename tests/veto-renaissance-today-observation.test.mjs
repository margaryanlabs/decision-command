import test from "node:test";
import assert from "node:assert/strict";
import {captureTodayObservation,readTodayObservation,saveTodayObservation,clearTodayObservation,compareTodayObservations,todayObservationKey} from "../src/domain/veto-today-observation.ts";
const A="11111111-1111-4111-8111-111111111111",B="22222222-2222-4222-8222-222222222222",now=1796688000000;
const report=(at,marks)=>({source:"Hyperliquid",status:"PARTIAL",upstreamStatus:"CURRENT",observedAt:at,markets:marks.map(([symbol,markPx])=>({symbol,markPx,priceObservedAt:at}))});
function fixture(){const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};}
test("only fresh current source observations can be captured",()=>{
 const r=report(now,[["BTC",100],["ETH",50]]);
 assert.deepEqual(captureTodayObservation(r,"ready",["ETH","ETH","missing"],now),{source:"Hyperliquid",observedAt:now,marks:[{symbol:"ETH",markPx:50}]});
 for(const bad of [{...r,upstreamStatus:"LAST_GOOD_UPSTREAM_UNAVAILABLE"},{...r,upstreamStatus:undefined},{...r,status:"UNAVAILABLE"},{...r,source:"other"},report(now-180001,[["BTC",100]]),report(now+1,[["BTC",100]]),report(now,[["BTC",0]]),report(now,[["BTC",100],["BTC",100]])]){
  assert.equal(captureTodayObservation(bad,"ready",["BTC"],now),null);
 }
 assert.equal(captureTodayObservation(r,"loading",["BTC"],now),null);
 assert.equal(captureTodayObservation(r,"error",["BTC"],now),null);
 assert.equal(captureTodayObservation({...r,markets:[{symbol:"BTC",markPx:100,priceObservedAt:now-1}]},"ready",["BTC"],now),null);
 const many=["BTC","ETH","SOL","HYPE","XRP","DOGE"];
 assert.equal(captureTodayObservation(report(now,many.map(s=>[s,1])),"ready",many,now).marks.length,5);
});
test("compare same exact contracts only, with increasing timestamps and valid age",()=>{
 const previous=captureTodayObservation(report(now-1000,[["BTC",100],["ETH",50]]),"ready",["BTC","ETH"],now);
 const current=captureTodayObservation(report(now,[["BTC",125],["SOL",10]]),"ready",["BTC","SOL"],now);
 assert.deepEqual(compareTodayObservations(previous,current,now),[{symbol:"BTC",previous:100,current:125,changePct:25}]);
 assert.deepEqual(compareTodayObservations(current,previous,now),[]);
 assert.deepEqual(compareTodayObservations(current,current,now),[]);
 assert.deepEqual(compareTodayObservations({...previous,observedAt:now-7*86400000-1},current,now),[]);
 assert.deepEqual(compareTodayObservations(previous,current,now+180001),[]);
 assert.deepEqual(compareTodayObservations({...previous,source:"other"},current,now),[]);
 assert.deepEqual(compareTodayObservations(previous,{...current,marks:[{symbol:"btc",markPx:125}]},now),[]);
});
test("owner scope, explicit replacement, expiration and deletion",()=>{
 const s=fixture(),base=captureTodayObservation(report(now,[["BTC",100]]),"ready",["BTC"],now);
 assert.equal(saveTodayObservation(s,A,base,now),true);
 assert.deepEqual(readTodayObservation(s,A,now),base);
 assert.equal(readTodayObservation(s,B,now),null);
 assert.equal(saveTodayObservation(s,A,base,now),false);
 assert.equal(saveTodayObservation(s,A,{...base,observedAt:now-1},now),false);
 const next={...base,observedAt:now+1};
 assert.equal(saveTodayObservation(s,A,next,now+1),true);
 assert.equal(saveTodayObservation(s,B,base,now),true);
 assert.equal(readTodayObservation(s,A,now+1+7*86400000+1),null);
 assert.equal(clearTodayObservation(s,A),true);
 assert.equal(readTodayObservation(s,A,now+1),null);
 assert.deepEqual(readTodayObservation(s,B,now+1),base);
 assert.equal(saveTodayObservation(s,"guest",base,now),false);
});
test("malformed records and storage errors fail closed",()=>{
 const s=fixture(),base=captureTodayObservation(report(now,[["BTC",100]]),"ready",["BTC"],now);
 for(const raw of ["{","x".repeat(2049),JSON.stringify({...base,owner:"private"}),JSON.stringify({...base,marks:[{symbol:"BTC",markPx:0}]}),JSON.stringify({...base,marks:[{symbol:"BTC",markPx:100},{symbol:"BTC",markPx:100}]})]){
  s.setItem(todayObservationKey(A),raw);assert.equal(readTodayObservation(s,A,now),null);
 }
 const denied={getItem:()=>{throw Error("denied")},setItem:()=>{throw Error("denied")},removeItem:()=>{throw Error("denied")}};
 assert.equal(readTodayObservation(denied,A,now),null);
 assert.equal(saveTodayObservation(denied,A,base,now),false);
 assert.equal(clearTodayObservation(denied,A),false);
 assert.equal(saveTodayObservation({setItem:()=>{},getItem:()=>null},A,base,now),false);
});
