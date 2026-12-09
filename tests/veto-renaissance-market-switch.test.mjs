import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {currentContinuityAllowed} from "../src/domain/veto-global-continuity.ts";

// Exercise the actual existing component handler, with synchronous state-setter
// fixtures. This does not substitute for React event/batching or browser QA.
const source=readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx",import.meta.url),"utf8");
const start=source.indexOf("  const chooseMarket = ");
const end=source.indexOf("  // New venues and builder derivatives",start);
assert.ok(start>=0&&end>start,"market selection handler missing");
const handler=stripTypeScriptTypes(source.slice(start,end));
function fixture({verified=true,replay=null}={}){
 const state={RequestedSavedMarket:"ETH",RequestedClose:1796687999999,LinkedReplayClose:1796687999999,LinkedReplayError:true,SavedMarketLinkError:true,Symbol:"BTC",IntervalValue:"4h",Replay:replay,PaperReview:{old:true},HistoricalAskSeed:{old:true},Playing:true,SelectedDrawingId:"old"};
 const writes=[];
 const ctx={symbol:"BTC",interval:"4h",markets:[],perpOk:true,spotOk:true,binanceSpotOk:true,binanceUsdmOk:true,INTERVALS:["1h","4h"],isChartMarketCoin:s=>["BTC","ETH"].includes(s),resolveVerifiedSelectedMarket:()=>verified?{}:null,drawingsMenuRef:{current:{open:true}}};
 for(const name of ["RequestedSavedMarket","RequestedClose","LinkedReplayClose","LinkedReplayError","SavedMarketLinkError","Symbol","IntervalValue","Replay","AutoTradeOpen","PaperReview","FocusedPaperRunId","EventStudy","HistoricalAskSeed","Playing","ReplaySpeed","SelectedScenario","ResearchDock","SelectedDrawingId","LensOpen","EditPrices","DrawingTool"]){
  ctx["set"+name]=value=>{writes.push(name);state[name]=value;};
 }
 const choose=runInNewContext(handler+"\nchooseMarket;",ctx);
 return {state,writes,choose};
}
function assertCleared(s){
 assert.equal(s.RequestedSavedMarket,null);
 assert.equal(s.RequestedClose,null);
 assert.equal(s.LinkedReplayClose,null);
 assert.equal(s.LinkedReplayError,false);
 assert.equal(s.SavedMarketLinkError,false);
 assert.equal(currentContinuityAllowed(s.Replay,s.RequestedClose??s.LinkedReplayClose,true),s.Replay===null);
}
test("explicit selection of the current market cancels the entire pending historical request",()=>{
 const f=fixture();f.choose("BTC","4h");assertCleared(f.state);
 assert.equal(f.state.Symbol,"BTC");assert.equal(f.state.IntervalValue,"4h");
 assert.ok(!f.writes.includes("PaperReview"));
});
test("market or timeframe switch clears old link and existing selection-scoped state",()=>{
 for(const [symbol,tf] of [["ETH","4h"],["BTC","1h"]]){
  const f=fixture({replay:{old:true}});f.choose(symbol,tf);assertCleared(f.state);
  assert.equal(f.state.Symbol,symbol);assert.equal(f.state.IntervalValue,tf);
  assert.equal(f.state.Replay,null);assert.equal(f.state.PaperReview,null);
  assert.equal(f.state.HistoricalAskSeed,null);assert.equal(f.state.SelectedDrawingId,null);
  assert.equal(f.state.Playing,false);
 }
});
test("invalid or unverified selection does not discard the pending historical request",()=>{
 for(const [symbol,tf,verified] of [["AAPL","4h",true],["BTC","8h",true],["ETH","4h",false]]){
  const f=fixture({verified});f.choose(symbol,tf);assert.equal(f.writes.length,0);
  assert.notEqual(f.state.RequestedClose,null);
 }
});
test("same-market cancellation does not end an already active Replay",()=>{
 const replay={old:true};const f=fixture({replay});f.choose("BTC","4h");assertCleared(f.state);
 assert.equal(f.state.Replay,replay);
 assert.ok(!f.writes.includes("Replay"));
});
