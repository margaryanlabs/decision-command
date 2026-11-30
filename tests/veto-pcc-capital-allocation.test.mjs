import test from "node:test";
import assert from "node:assert/strict";
import {manualAssets,manualCapitalScenario,paperCapitalAllocation} from "../src/domain/veto-pcc-capital-allocation.ts";
const rows=(btc="100",eth="100",shock="-20")=>manualAssets.map(asset=>({asset,amount:asset==="BTC"?btc:asset==="ETH"?eth:"",shock:asset==="BTC"?shock:asset==="ETH"?"10":"0"}));
test("manual scenario arithmetic and separation",()=>{
 const r=manualCapitalScenario(rows());assert.equal(r.total,200);assert.equal(r.stressedTotal,190);assert.equal(r.impact,-10);assert.equal(r.largestWeightPct,50);assert.equal(r.verifiedBalance,false);assert.equal(r.authorizesTrade,false);
 for(const input of [rows("-1"),rows("1e6"),rows("100","100",""),rows("100","100","-101"),rows("","")])assert.equal(manualCapitalScenario(input),null);
});
const slot=Date.parse("2026-11-30T00:00:00Z"),iso=t=>new Date(t).toISOString();
const run=(id,symbol,equity)=>({id,symbol,public_observer:false,portfolio:{ticks:[{slot:iso(slot),observed_at:iso(slot+1000),equity_usd:equity}]}});
test("matched paper allocations include cash but never claim exposure",()=>{
 const r=paperCapitalAllocation([run("a","BTC",100),run("b","ETH",50),run("c","BTC",50)],slot,slot+2000,200);
 assert.equal(r.rows[0].equity,150);assert.equal(r.rows[0].weight,75);assert.equal(r.positionExposureMeasured,false);assert.equal(r.realCapital,false);
});
test("reject missing, future, public and inconsistent marks",()=>{
 const r=run("a","BTC",100);
 assert.equal(paperCapitalAllocation([r],slot,slot,100),null);
 assert.equal(paperCapitalAllocation([r],slot,slot+2000,200),null);
 assert.equal(paperCapitalAllocation([{...r,public_observer:true}],slot,slot+2000,100),null);
 assert.equal(paperCapitalAllocation([r,r],slot,slot+2000,200),null);
});
