import test from "node:test";
import assert from "node:assert/strict";
import {makeV169ResearchInput} from "../src/domain/veto-charts-v169-research-source.ts";
import {
  isV172SupportedInstrument,projectV172ServerResearch,
} from "../src/domain/veto-charts-v172-server-research.ts";

const DAY=86_400_000,H4=14_400_000,NOW=Date.UTC(2026,10,14,12);
const align=(t,step)=>Math.floor(t/step)*step;
const bars=(step,count,start,base)=>Array.from({length:count},(_,i)=>{
 const at=start+i*step,close=base+i*.23;
 return {openTime:at,closeTime:at+step-1,open:close-.4,
  high:close+1.2,low:close-1.2,close,volume:100+i,trades:8};
});
const snapshot=(symbol="BTC")=>{
 const market={coin:symbol,base:symbol,quote:"USD",kind:"perp",
  venue:"Hyperliquid",label:symbol,assetClass:"crypto"};
 return makeV169ResearchInput({
  selectedCoin:symbol,verifiedMarket:market,
  dailyRows:bars(DAY,230,align(NOW,DAY)-229*DAY,200),
  fourHourRows:bars(H4,90,align(NOW,H4)-89*H4,250),
  dailyFetchedAt:NOW+200,fourHourFetchedAt:NOW+400,
  asOf:NOW+500,
 });
};

test("only canonical native Hyperliquid BTC and ETH qualify for V172",()=>{
 assert.equal(isV172SupportedInstrument("HYPERLIQUID:PERP:BTC"),true);
 assert.equal(isV172SupportedInstrument("HYPERLIQUID:PERP:ETH"),true);
 for(const id of ["BTC","BINANCE:SPOT:BTCUSDT","BINANCE:USDM:ETHUSDT",
   "HYPERLIQUID:PERP:SOL","HYPERLIQUID:SPOT:BTC","xyz:BTC",""]){
  assert.equal(isV172SupportedInstrument(id),false);
 }
});
test("structural fetch from server becomes a READ_ONLY, never executable view",()=>{
 const receipt=snapshot();
 assert.equal(receipt.status,"READY");
 const view=projectV172ServerResearch("HYPERLIQUID:PERP:BTC",receipt,NOW+700);
 assert.equal(view.status,"READ_ONLY");
 assert.equal(view.reason,"SERVER_SOURCE_VERIFIED_STRUCTURALLY");
 assert.equal(view.source,"HYPERLIQUID_PUBLIC_CANDLES");
 assert.equal(view.ownerAuthenticatedByChartsServer,true);
 assert.equal(view.scope,"OWNER_SESSION_READ_ONLY");
 assert.equal(view.observations.dailyClosedBars,229);
 assert.equal(view.observations.fourHourClosedBars,89);
 assert.equal(view.protocols.length,2);
 assert.equal(view.protocols.every(x=>x.status!=="WITHHELD"),true);
 assert.equal(view.protocols.every(x=>x.authorizesPaperOrder===false),true);
 assert.equal(view.protocols.every(x=>x.authorizesLiveOrder===false),true);
 assert.equal(view.persistedToOwnerLedger,false);
 assert.equal(view.linkedPaperRunId,null);
 assert.equal(view.linkedExecutionId,null);
 assert.equal(view.attributablePaperPnlUsd,null);
});
test("a genuine ETH source is kept separate from BTC",()=>{
 const receipt=snapshot("ETH");
 const view=projectV172ServerResearch("HYPERLIQUID:PERP:ETH",receipt,NOW+1000);
 assert.equal(view.status,"READ_ONLY");
 assert.equal(view.instrumentId,"HYPERLIQUID:PERP:ETH");
 assert.equal(view.protocols.every(x=>x.instrumentId==="HYPERLIQUID:PERP:ETH"),true);
});
test("wrong requested instrument cannot relabel provider receipts",()=>{
 const view=projectV172ServerResearch("HYPERLIQUID:PERP:ETH",snapshot(),NOW+1000);
 assert.equal(view.status,"WITHHELD");
 assert.equal(view.reason,"INVALID_SOURCE_IDENTITY");
 assert.equal(view.protocols.length,0);
});
test("unregistered Binance is never silently converted to Hyperliquid evidence",()=>{
 const view=projectV172ServerResearch("BINANCE:SPOT:BTCUSDT",snapshot(),NOW+1000);
 assert.equal(view.status,"WITHHELD");
 assert.equal(view.reason,"UNSUPPORTED_SOURCE");
 assert.equal(view.instrumentId,null);
});
test("provider data unavailable or invalid receipt cannot create scenario evidence",()=>{
 const source=snapshot();
 const invalid={...source,status:"WITHHELD",input:null};
 assert.equal(projectV172ServerResearch("HYPERLIQUID:PERP:BTC",invalid,NOW+800).reason,"SOURCE_WITHHELD");
 assert.equal(projectV172ServerResearch("HYPERLIQUID:PERP:BTC",null,NOW+800).protocols.length,0);
});
test("source response clock and instrument identity are strictly bound",()=>{
 const receipt=snapshot();
 receipt.input.source.dailyFetchedAt=receipt.input.asOf+30;
 assert.equal(projectV172ServerResearch("HYPERLIQUID:PERP:BTC",receipt,NOW+1000).reason,
  "INVALID_SOURCE_IDENTITY");
});
test("tampered source counts are rejected instead of presenting false coverage",()=>{
 const receipt=snapshot();
 receipt.fourHourCount=999;
 assert.equal(projectV172ServerResearch("HYPERLIQUID:PERP:BTC",receipt,NOW+1000).reason,
  "INVALID_SOURCE_IDENTITY");
});
test("a stale server projection never claims current readiness",()=>{
 const view=projectV172ServerResearch("HYPERLIQUID:PERP:BTC",snapshot(),NOW+150_000);
 assert.equal(view.status,"WITHHELD");
 assert.equal(view.reason,"INVALID_SOURCE_IDENTITY");
});
test("invalid and pre-source evaluation clocks cannot advance research state",()=>{
 const receipt=snapshot();
 const noClock=projectV172ServerResearch("HYPERLIQUID:PERP:BTC",receipt,Number.NaN);
 assert.equal(noClock.reason,"INVALID_SERVER_CLOCK");
 const before=projectV172ServerResearch("HYPERLIQUID:PERP:BTC",receipt,NOW);
 assert.equal(before.reason,"INVALID_SOURCE_IDENTITY");
});
test("V172 source result cannot create Paper outcomes even on RESEARCH_CANDIDATE",()=>{
 const v=projectV172ServerResearch("HYPERLIQUID:PERP:BTC",snapshot(),NOW+700);
 assert.equal(v.linkedPaperRunId,null);
 assert.equal(v.linkedExecutionId,null);
 assert.equal(v.linkedOutcomeId,null);
 assert.equal(v.attributablePaperPnlUsd,null);
 assert.equal(v.authorizesPaperOrder,false);
 assert.equal(v.authorizesLiveOrder,false);
});
