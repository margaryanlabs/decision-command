import assert from "node:assert/strict";
import test from "node:test";
import {calculateMr02Report,MR02_ASSETS} from "../src/domain/research-mr02-cross-asset.ts";
const now=Date.parse("2026-10-10T15:50:00.000Z");
const mk=(symbol,agoSec,state="WAIT",id=agoSec+"")=>({
  symbol,at:now-agoSec*1000,id:symbol+"-"+id,
  enteredAt:new Date(now-agoSec*1000).toISOString(),state,ordinal:0,
  previous:null,quality:null,safety:null,
});
const input=(symbol,points,extra={})=>({
  symbol,points,sourceCapped:false,transport:"LIVE",...extra,
});
test("fixed triple cohort produces ONLY recorded state entries with real timestamps",()=>{
  const points=[mk("BTC",140,"WAIT"),mk("BTC",110,"READY"),mk("BTC",12,"OBSERVE")];
  const r=calculateMr02Report([
    input("BTC",points),
    input("ETH",[mk("ETH",18,"VETO")]),
    input("SOL",[mk("SOL",5,"WAIT")])
  ],now);
  assert.equal(r.validatedAlpha,false);assert.equal(r.tradingEnabled,false);
  assert.equal(r.rows[0].observed,3);
  assert.deepEqual(r.rows[0].entries,{READY:1,OBSERVE:1,WAIT:1,VETO:0,NO_DATA:0});
  assert.equal(r.rows[0].transitions,2);
  assert.equal(r.rows[0].fastChanges,1);
  assert.equal(r.rows[0].medianSeconds,64);
  assert.equal(r.rows[0].status,"LOW_SAMPLE");
  assert.equal(r.buckets.reduce((s,b)=>s+(b.BTC??0),0),3);
  assert.equal(r.buckets.length,6);
});
test("missing venue source is NULL, never a painted zero",()=>{
  const r=calculateMr02Report([input("BTC",[mk("BTC",3)])],now);
  assert.equal(r.rows[1].status,"UNAVAILABLE");
  assert.ok(r.buckets.every(b=>b.ETH===null&&b.SOL===null));
  assert.equal(r.buckets.reduce((n,b)=>n+(b.BTC??0),0),1);
});
test("stale, capped, missing-env and loading preserve explicit fail-closed state",()=>{
  const points=Array.from({length:40},(_,i)=>mk("BTC",300+i*40,i%2?"WAIT":"READY"));
  const r=calculateMr02Report([
    input("BTC",points),
    input("ETH",[mk("ETH",4)],{transport:"MISSING_ENV"}),
    input("SOL",[mk("SOL",5)],{sourceCapped:true}),
  ],now);
  assert.equal(r.rows[0].status,"SOURCE_STALE");
  assert.equal(r.rows[1].status,"UNAVAILABLE");
  assert.equal(r.rows[2].status,"CAPPED");
  assert.equal(r.allSourcesObserved,false);
});
test("full observed source status requires nonstale 20+ real records",()=>{
  const points=Array.from({length:25},(_,i)=>mk("BTC",25-i,"WAIT",String(i)));
  const r=calculateMr02Report([
    input("BTC",points),
    input("ETH",points.map((p,i)=>({...p,id:"ETH-"+i,symbol:"ETH"}))),
    input("SOL",points.map((p,i)=>({...p,id:"SOL-"+i,symbol:"SOL"}))),
  ],now);
  assert.equal(r.allSourcesObserved,true);
  assert.equal(r.rows[0].transitions,0);
  assert.equal(r.rows[0].fastChanges,0);
  assert.equal(r.rows[0].medianSeconds,null);
});
test("reject duplicates, cross assets, invented states, future and old records",()=>{
  const good=mk("BTC",10);
  const r=calculateMr02Report([input("BTC",[
    good,good,mk("ETH",5),mk("BTC",-20),mk("BTC",3700),
    mk("BTC",3,"EVIL"),mk("BTC",8,"toString"),
  ])],now);
  assert.equal(r.rows[0].observed,1);
  assert.equal(r.rows[0].entries.WAIT,1);
  assert.ok(r.buckets.every(b=>b.ETH===null));
  assert.throws(()=>calculateMr02Report([input("BTC",[]),input("BTC",[])],now),/COHORT/);
});

test("SSR and first hydration zero clock render stable loading cohort, never fatal",()=>{
  for(const clock of [0,-1,Number.NaN,Number.POSITIVE_INFINITY]){
    const r=calculateMr02Report([input("BTC",[mk("BTC",10)])],clock);
    assert.equal(r.allSourcesObserved,false);
    assert.equal(r.validatedAlpha,false);
    assert.equal(r.lastObservedAt,null);
    assert.equal(r.buckets.length,0);
    assert.deepEqual(r.rows.map(x=>x.status),["CONNECTING","CONNECTING","CONNECTING"]);
  }
});

test("SSR sentinel ignores malformed input and never manufactures evidence",()=>{
  const r=calculateMr02Report([
    input("BTC",[mk("BTC",10)]),
    input("BTC",[mk("BTC",20)]),
  ],0);
  assert.deepEqual(r.rows.map(row=>row.observed),[0,0,0]);
  assert.deepEqual(r.rows.map(row=>row.status),["CONNECTING","CONNECTING","CONNECTING"]);
  assert.equal(r.allSourcesObserved,false);
  assert.equal(r.tradingEnabled,false);
  assert.equal(r.validatedAlpha,false);
});

test("a valid client clock still rejects duplicate cohorts",()=>{
  assert.throws(()=>calculateMr02Report([
    input("BTC",[]),input("BTC",[]),
  ],now),/INVALID_MR02_COHORT/);
});
