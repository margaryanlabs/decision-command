import test from "node:test";
import assert from "node:assert/strict";
import {energyReceipts} from "../src/domain/veto-council-energy.ts";
const now=Date.parse("2026-11-24T12:00:00Z"),day=86400000;
const rows=Array.from({length:21},(_,i)=>new Date(now-(21-i)*day).toISOString().slice(0,10)+","+(100+i));
const csv=(id="DCOILWTICO",data=rows)=>["observation_date,"+id,...data].join("\n");
test("source-bound spot price, observation return and range",()=>{const r=energyReceipts(csv(),"WTI",now);assert.equal(r[0].value,120);assert.ok(Math.abs(r[1].value-20)<1e-10);assert.equal(r[2].value,20);assert.equal(r[0].unit,"USD/barrel");});
test("wrong series, duplicate dates and future records fail closed",()=>{assert.ok(energyReceipts(csv(),"BRENT",now).every(r=>r.status==="UNAVAILABLE"));assert.ok(energyReceipts(csv("DCOILWTICO",[...rows,rows.at(-1)]),"WTI",now).every(r=>r.status==="UNAVAILABLE"));assert.ok(energyReceipts(csv("DCOILWTICO",[...rows,"2027-01-01,100"]),"WTI",now).every(r=>r.status==="UNAVAILABLE"));});
test("negative WTI price preserved, percentage return withheld",()=>{const d=[...rows];d[20]=d[20].split(",")[0]+",-10";const r=energyReceipts(csv("DCOILWTICO",d),"WTI",now);assert.equal(r[0].value,-10);assert.equal(r[1].status,"UNAVAILABLE");assert.equal(r[2].value,129);});
test("missing observations never fabricated and stale series unavailable",()=>{const r=energyReceipts(csv("DCOILWTICO",rows.slice(-2)),"WTI",now);assert.equal(r[0].status,"OBSERVED");assert.equal(r[1].status,"UNAVAILABLE");assert.ok(energyReceipts(csv(),"WTI",now+30*day).every(r=>r.status==="UNAVAILABLE"));});
test("cache retains FRED retrieval clock and refuses expired snapshots",()=>{
  const at=now-600000,r=energyReceipts(csv(),"WTI",now,at);
  assert.ok(r.every(x=>x.status==="OBSERVED"&&x.retrievedAt===new Date(at).toISOString()));
  for(const invalid of [now+1,now-900001,0])assert.ok(energyReceipts(csv(),"WTI",now,invalid).every(x=>x.status==="UNAVAILABLE"));
});
