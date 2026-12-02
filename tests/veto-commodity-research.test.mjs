import test from "node:test";
import assert from "node:assert/strict";
import {researchCommodity} from "../src/domain/veto-commodity-research.ts";
import {ENERGY_SERIES} from "../src/domain/veto-council-energy.ts";
const cutoffMs=Date.parse("2026-12-01T12:00:00Z"),availableMs=cutoffMs-3600000,observedMs=Date.parse("2026-11-30T00:00:00Z"),receiptId="a".repeat(64);
const fixture=(symbol="WTI",prices=[60,65])=>{
 const id="commodity_reference:"+symbol,context={version:"financial-context-v1",instrument:{id,kind:"commodity_reference",symbol},cutoffMs,dataState:"OBSERVED",authorizesTrade:false,
 observation:{instrumentId:id,observationKind:"REFERENCE",interval:null,source:"EIA_FRED",evidenceId:receiptId,availableMs,observedMs}};
 const csv=["observation_date,"+ENERGY_SERIES[symbol].id,...prices.map((p,i)=>new Date(observedMs-(prices.length-1-i)*86400000).toISOString().slice(0,10)+","+p)].join("\n");
 return {context,archive:{instrumentId:id,receiptId,source:"EIA_FRED",availableMs,observedMs,csv}};
};
test("official series and units retained for each exact commodity",()=>{
 for(const symbol of ["WTI","BRENT","NATGAS"]){
  const {context,archive}=fixture(symbol,Array.from({length:21},(_,i)=>100+i));
  const r=researchCommodity(context,archive);assert.equal(r.state,"OBSERVED");assert.equal(r.spot.spot,120);
  assert.equal(r.spot.unit,ENERGY_SERIES[symbol].unit);assert.equal(r.spot.range20,20);
  assert.ok(Math.abs(r.spot.return20-20)<1e-10);assert.equal(r.authorizesTrade,false);
  assert.equal(r.fundamentals.inventory,null);assert.equal(r.futuresCurve,null);
 }
});
test("negative WTI is not replaced with futures or fabricated positive returns",()=>{
 const {context,archive}=fixture("WTI",[-10,-5]);
 const r=researchCommodity(context,archive);assert.equal(r.state,"OBSERVED");assert.equal(r.spot.spot,-5);assert.equal(r.spot.return20,null);
 const gas=fixture("NATGAS",[-10,-5]);assert.equal(researchCommodity(gas.context,gas.archive).reason,"INVALID_SERIES");
});
test("reject wrong series, clocks, receipts and unsupported asset types",()=>{
 const {context,archive}=fixture();
 assert.equal(researchCommodity(context,{...archive,csv:fixture("BRENT").archive.csv}).reason,"INVALID_SERIES");
 assert.equal(researchCommodity(context,{...archive,receiptId:"b".repeat(64)}).reason,"UNVERIFIED_RECEIPT");
 assert.equal(researchCommodity(context,{...archive,availableMs:cutoffMs+1}).reason,"UNVERIFIED_RECEIPT");
 assert.equal(researchCommodity({...context,dataState:"STALE"},archive).reason,"UNVERIFIED_RECEIPT");
 assert.equal(researchCommodity({...context,instrument:{id:"spot_reference:XAU",symbol:"XAU",kind:"spot_reference"}},archive).reason,"UNSUPPORTED_REFERENCE");
 assert.equal(researchCommodity({...context,instrument:{id:"etf:ARCX:USO",kind:"etf",symbol:"USO"}},archive).reason,"INVALID_SCOPE");
 assert.equal(researchCommodity(context,null).reason,"MISSING_EVIDENCE");
 assert.equal(researchCommodity(context,{...archive,csv:archive.csv+"\n2026-12-02,90"}).reason,"INVALID_SERIES");
});
