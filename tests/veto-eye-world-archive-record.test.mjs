import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {encodeEyeWorldArchiveRecord as encode,decodeEyeWorldArchiveRecord as decode} from "../src/domain/eye-world-archive-record.server.ts";
const at=Date.parse("2026-11-30T12:00:00Z");
const snap=(time=at)=>({events:[],feeds:[{source:"NASA EONET",state:"ready",fetchedAt:time,count:0},{source:"USGS",state:"ready",fetchedAt:time,count:0}]});
test("valid empty official capture round trips and respects cutoff",()=>{
 const record=encode(snap(),at);
 assert.equal(record.status,"ACCEPTED");
 assert.deepEqual(decode(record,at).snapshot,snap());
 assert.equal(decode(record,at-1),null);
 assert.equal(encode(snap(),0),null);
});
test("failed attempt retains no source payload",()=>{
 const bad=snap();bad.feeds=bad.feeds.map(f=>({...f,state:"error",fetchedAt:null}));
 const record=encode(bad,at);
 assert.equal(record.status,"REJECTED");assert.equal(record.payload,null);
 assert.equal(decode(record,at).snapshot,null);
});
test("tampered payload, clock, slot or digest is rejected",()=>{
 const r=encode(snap(),at);
 for(const patch of [{payload:r.payload+" "},{capturedAt:at-1},{slot:r.slot+1},{digest:"0".repeat(64)},{status:"REJECTED"}])
  assert.equal(decode({...r,...patch},at),null);
});
test("even a rehashed invalid receipt cannot be admitted",()=>{
 const r=encode(snap(),at);
 const payload=JSON.stringify(snap(at+1));
 const digest=createHash("sha256").update(JSON.stringify([r.schema,r.capturedAt,r.slot,r.status,payload]),"utf8").digest("hex");
 assert.equal(decode({...r,payload,digest},at),null);
});
test("oversize payload fails closed without retaining provider content",()=>{
 const big={...snap(),extra:"x".repeat(140000)};
 const r=encode(big,at);assert.equal(r.status,"REJECTED");assert.equal(r.payload,null);
});
test("slot metadata is deterministic, not proof of continuous collection",()=>{
 assert.equal(encode(snap(),at).slot,encode(snap(at+899999),at+899999).slot);
 assert.equal(encode(snap(at+900000),at+900000).slot,encode(snap(),at).slot+1);
});
