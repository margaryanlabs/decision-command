import test from "node:test";
import assert from "node:assert/strict";
import {buildEyeInformationDivergence as run} from "../src/domain/eye-information-divergence.ts";
const t=1800000000000;
const sample=(id,m,c,at=t)=>({id,status:"READY",checkedAt:at,acceptedCount:m+c,uniqueCount:m+c,topics:{MACRO:m,CRYPTO:c,ENERGY:0,GEOPOLITICS:0,EQUITIES:0,GENERAL:0}});
const snap=(sources,at=t)=>({asOf:at,sampling:"BOUNDED_ADAPTER_OUTPUT",sources,publicOpinionMeasured:false});
test("total variation is symmetric and bounded; direction is explicit",()=>{
 const r=run([snap([sample("COINDESK",0,10),sample("BBC_BUSINESS",10,0)])],t);
 assert.equal(r.state,"OBSERVED");assert.equal(r.pairs[0].left,"BBC_BUSINESS");assert.equal(r.pairs[0].totalVariation,1);
 assert.equal(r.pairs[0].topics[0].deltaPercentagePoints,100);assert.equal(r.misinformationEstablished,false);
});
test("equal shares with unequal counts have zero divergence",()=>{
 assert.equal(run([snap([sample("BBC_BUSINESS",2,8),sample("COINDESK",4,16)])],t).pairs[0].totalVariation,0);
});
test("same publisher, official and discovery feeds are not independent comparisons",()=>{
 assert.equal(run([snap([sample("VEDOMOSTI_GLOBAL",10,0),sample("VEDOMOSTI_MARKETS",0,10),sample("GDELT",10,0),sample("FEDERAL_RESERVE",0,10)])],t).state,"NO_COMPARABLE_PAIR");
});
test("small, inconsistent or mismatched receipt times excluded",()=>{
 for(const s of [sample("COINDESK",1,1),sample("COINDESK",5,5,t-60001),{...sample("COINDESK",5,5),uniqueCount:11}])assert.equal(run([snap([sample("BBC_BUSINESS",10,0),s])],t).state,"NO_COMPARABLE_PAIR");
});
test("future snapshots are excluded; old snapshots are stale",()=>{
 const a=snap([sample("BBC_BUSINESS",10,0),sample("COINDESK",0,10)]);
 assert.equal(run([a],t-1).state,"NO_CAPTURE");assert.equal(run([a],t+900001).state,"STALE");
});
test("duplicate source IDs and capture clocks rejected",()=>{
 const a=snap([sample("BBC_BUSINESS",10,0)]);
 assert.equal(run([a,a],t),null);assert.equal(run([snap([a.sources[0],a.sources[0]])],t),null);
});
