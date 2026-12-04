import test from "node:test";
import assert from "node:assert/strict";
import {readEyeOverview,fetchEyeOverview} from "../src/domain/eye-market-overview.ts";
const now=Date.parse("2026-11-24T18:00:00Z"),at=new Date(now).toISOString(),period="2026-11-23";
const base={id:"ENERGY_SPOT",status:"OBSERVED",source:"EIA via FRED",sourceUrl:"https://fred.stlouisfed.org/series/DCOILWTICO",period,retrievedAt:at,value:64,unit:"USD/barrel",detail:"WTI"};
const energy={ok:true,symbol:"WTI",receipts:[base,{...base,id:"ENERGY_RETURN20",value:-3,unit:"% 20 observation return"},{...base,id:"ENERGY_RANGE20",detail:"WTI · 21 observation range"}]};
test("EIA spot identity, same-period return and actual retrieval",()=>{
  const x=readEyeOverview("WTI",energy,now);assert.equal(x.value,64);assert.equal(x.change20,-3);
  assert.equal(readEyeOverview("BRENT",energy,now),null);
  assert.equal(readEyeOverview("WTI",{...energy,receipts:[{...base,sourceUrl:"https://example.com"},...energy.receipts.slice(1)]},now),null);
  assert.equal(readEyeOverview("WTI",{...energy,receipts:[{...base,retrievedAt:"2026-11-22T00:00:00Z"},...energy.receipts.slice(1)]},now),null);
  assert.equal(readEyeOverview("WTI",{...energy,receipts:[base,{...energy.receipts[1],period:"2026-11-20"},energy.receipts[2]]},now).change20,null);
});
const points=Array.from({length:21},(_,i)=>{const t=Date.parse("2026-11-03T00:00:00Z")+i*86400000;return {date:new Date(t).toISOString().slice(0,10),timeMs:t,close:100+i};});
const equity={ok:true,series:{source:"TWELVE_DATA",symbol:"SPY",sourceUrl:"https://twelvedata.com/docs",interval:"1day",kind:"OHLC",adjustment:"splits",retrievedAt:at,instrument:{id:"etf:ARCX:SPY",symbol:"SPY",mic:"ARCX",kind:"etf",currency:"USD",timezone:"America/New_York"},points}};
test("ETF return recomputed from verified dated closes; wrong venue and duplicate rejected",()=>{
  const x=readEyeOverview("SPY",equity,now);assert.equal(x.value,120);assert.ok(Math.abs(x.change20-20)<1e-9);
  assert.equal(readEyeOverview("QQQ",equity,now),null);
  assert.equal(readEyeOverview("SPY",{...equity,series:{...equity.series,instrument:{...equity.series.instrument,mic:"XNAS"}}},now),null);
  assert.equal(readEyeOverview("SPY",{...equity,series:{...equity.series,points:[...points,points.at(-1)]}},now),null);
  assert.equal(readEyeOverview("SPY",{...equity,series:{...equity.series,adjustment:"none"}},now),null);
});
test("provider outage stays unavailable and routes stay fixed",async()=>{
  const seen=[];const x=await fetchEyeOverview("WTI",new AbortController().signal,async path=>{seen.push(path);return new Response("",{status:503});},()=>now);
  assert.equal(x,null);assert.deepEqual(seen,["/api/eye-energy?symbol=WTI"]);
  const y=await fetchEyeOverview("SPY",new AbortController().signal,async path=>{seen.push(path);return Response.json(equity);},()=>now);
  assert.equal(y.value,120);assert.equal(seen[1],"/api/charts-multi-asset?symbol=SPY&interval=1day");
});
