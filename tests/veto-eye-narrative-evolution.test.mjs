import test from "node:test";
import assert from "node:assert/strict";
import {buildEyeNarrativeEvolution} from "../src/domain/eye-narrative-evolution.ts";
const t=1800000000000,step=240000;
const sample=(at,macro,crypto,id="BBC_BUSINESS",status="READY")=>({id,status,checkedAt:at,acceptedCount:macro+crypto,uniqueCount:macro+crypto,topics:{MACRO:macro,CRYPTO:crypto,ENERGY:0,GEOPOLITICS:0,EQUITIES:0,GENERAL:0}});
const snap=(at,sources)=>({asOf:at,sampling:"BOUNDED_ADAPTER_OUTPUT",sources,publicOpinionMeasured:false});
const a=snap(t,[sample(t,2,8)]),b=snap(t+step,[sample(t+step,6,4)]);
test("same adapter shares, signed percentage points and counts",()=>{
 const r=buildEyeNarrativeEvolution([a,b],t+step);
 assert.equal(r.state,"OBSERVED");assert.equal(r.sources[0].beforeSize,10);
 const m=r.sources[0].shifts[0];assert.equal(m.deltaPercentagePoints,40);assert.equal(m.direction,"INCREASED");
 assert.equal(r.sources[0].shifts[1].deltaPercentagePoints,-40);
 assert.equal(r.statisticalSignificanceEstablished,false);assert.equal(r.marketImpactVerified,false);
});
test("doubling sample size with unchanged proportions is not a shift",()=>{
 const r=buildEyeNarrativeEvolution([a,snap(t+step,[sample(t+step,4,16)])],t+step);
 assert.ok(r.sources[0].shifts.every(s=>s.direction==="UNCHANGED"&&s.deltaPercentagePoints===0));
});
test("different adapters, failed receipt and small samples are not comparable",()=>{
 for(const s of [sample(t+step,6,4,"GDELT"),sample(t+step,6,4,"BBC_BUSINESS","UNAVAILABLE"),sample(t+step,1,2)]){
  assert.equal(buildEyeNarrativeEvolution([a,snap(t+step,[s])],t+step).state,"NO_COMPARABLE_SOURCE");
 }
});
test("future and stale captures, gaps and initial baseline are explicit",()=>{
 assert.equal(buildEyeNarrativeEvolution([a,b],t).state,"NO_BASELINE");
 assert.equal(buildEyeNarrativeEvolution([a,b],t+step+900001).state,"STALE");
 assert.equal(buildEyeNarrativeEvolution([a,snap(t+1000,[sample(t+1000,6,4)])],t+1000).state,"NO_COMPARABLE_SOURCE");
 assert.equal(buildEyeNarrativeEvolution([a,snap(t+900001,[sample(t+900001,6,4)])],t+900001).state,"NO_COMPARABLE_SOURCE");
});
test("inconsistent topic count and future receipt do not become signals",()=>{
 for(const s of [{...sample(t+step,6,4),uniqueCount:9},{...sample(t+step,6,4),checkedAt:t+step+1}]){
  assert.equal(buildEyeNarrativeEvolution([a,snap(t+step,[s])],t+step).state,"NO_COMPARABLE_SOURCE");
 }
});
test("duplicate adapters and nonmonotonic history fail closed",()=>{
 assert.equal(buildEyeNarrativeEvolution([a,a],t),null);
 assert.equal(buildEyeNarrativeEvolution([a,snap(t+step,[b.sources[0],b.sources[0]])],t+step),null);
});
