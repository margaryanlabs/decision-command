import test from "node:test";
import assert from "node:assert/strict";
import {parseEnergyMarketReadout} from "../src/domain/veto-energy-market-readout.ts";

const now=Date.parse("2026-11-24T15:00:00Z");
const sourceUrl="https://fred.stlouisfed.org/series/DCOILWTICO";
const common={status:"OBSERVED",source:"EIA via FRED",sourceUrl,period:"2026-11-20",retrievedAt:"2026-11-24T14:00:00Z",unit:"USD/barrel"};
const payload=()=>({ok:true,symbol:"WTI",receipts:[
  {...common,id:"ENERGY_SPOT",value:67.5},
  {...common,id:"ENERGY_RETURN20",unit:"% 20 observation return",value:-2.2},
  {...common,id:"ENERGY_RANGE20",value:5.5}
]});
test("display exact source, date and units",()=>{
  assert.deepEqual(parseEnergyMarketReadout(payload(),"WTI",now),{date:"2026-11-20",retrievedAt:common.retrievedAt,spot:67.5,return20:-2.2,range20:5.5,unit:common.unit,sourceUrl});
});
test("reject wrong instrument and stale or malformed date",()=>{
  assert.equal(parseEnergyMarketReadout(payload(),"BRENT",now),null);
  for(const period of ["2026-10-20","2026-11-31","2026-11-25"]){
    const p=payload();p.receipts[0].period=period;assert.equal(parseEnergyMarketReadout(p,"WTI",now),null);
  }
});
test("never accept duplicate or substituted spot receipt",()=>{
  const p=payload();p.receipts.push({...p.receipts[0]});assert.equal(parseEnergyMarketReadout(p,"WTI",now),null);
  const q=payload();q.receipts[0].sourceUrl="https://example.com";assert.equal(parseEnergyMarketReadout(q,"WTI",now),null);
});
test("secondary metrics independently fail closed",()=>{
  const p=payload();p.receipts[1].period="2026-11-19";p.receipts[2].value=-1;
  const r=parseEnergyMarketReadout(p,"WTI",now);assert.equal(r.spot,67.5);assert.equal(r.return20,null);assert.equal(r.range20,null);
});
test("negative WTI and missing metrics stay distinct from zero",()=>{
  const p=payload();p.receipts[0].value=-10;p.receipts=p.receipts.slice(0,1);
  const r=parseEnergyMarketReadout(p,"WTI",now);assert.equal(r.spot,-10);assert.equal(r.return20,null);
});
