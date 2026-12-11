import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";

// Actual component handlers, with controlled state and projection fixtures.
// Does not simulate React effects or the analytical service.
const source=readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx",import.meta.url),"utf8");
function extract(start,end){
 const a=source.indexOf(start),b=source.indexOf(end,a);
 assert.ok(a>=0&&b>a,start);
 return source.slice(a,b);
}
const code=stripTypeScriptTypes(extract("  function askRange(){","  const [pointAsk")+extract("  function askSelectedCandle(","  const followDecisionScenario")+extract("  const askAboutReplay = ","  const explainReplayStructure"));
const stamp=1796687999999;
const range={first:stamp-3600000,last:stamp,scope:"scope"};
function fixture(overrides={}){
 const state={RangeAsk:range,PointAsk:{closeTime:stamp},HistoricalAskSeed:{nonce:2,question:"old",sliceKey:"slice"},Playing:true,TimelineOpen:true};
 const calls=[];
 const ctx={selectedRange:range,rangeScope:"scope",copilotReview:true,context:{selectedObjectId:null},selectedVerifiedMarket:{},candleSource:"source",activeChartSliceKey:"slice",liveSourceUntrusted:false,nativePrimaryActive:false,replay:{},current:{pending:false,failed:false},drawingTool:"cursor",displayedWindow:{rows:[{closeTime:stamp}]},projectCopilotContext:()=>({status:"READY_LOCAL",focus:{kind:"CANDLE"}}),pointNonce:{current:3},ready:true,result:{lastCloseTime:stamp},ru:false,chartSliceKey:()=>"slice",openTab:tab=>calls.push(tab),...overrides};
 for(const key of Object.keys(state))ctx["set"+key]=value=>{calls.push(key);state[key]=typeof value==="function"?value(state[key]):value;};
 const handlers=runInNewContext(code+"\n({askRange,askSelectedCandle,askAboutReplay});",ctx);
 return {state,calls,handlers,ctx};
}
test("explicit range ask retires point and replay seed without changing marked bounds",()=>{
 const f=fixture();f.handlers.askRange();assert.equal(f.state.RangeAsk,range);assert.equal(f.state.PointAsk,null);assert.equal(f.state.HistoricalAskSeed,null);assert.equal(f.ctx.selectedRange,range);assert.equal(f.calls.at(-1),"ask");
});
test("explicit candle ask retires range report and replay seed, including invalid point",()=>{
 for(const liveSourceUntrusted of [false,true]){const f=fixture({liveSourceUntrusted});f.handlers.askSelectedCandle(stamp);assert.equal(f.state.RangeAsk,null);assert.equal(f.state.HistoricalAskSeed,null);assert.equal(f.state.PointAsk.closeTime,stamp);assert.equal(f.state.PointAsk.retired,liveSourceUntrusted);assert.equal(f.calls.at(-1),"ask");}
});
test("replay snapshot ask retires both selection requests and pauses playback",()=>{
 const f=fixture();f.handlers.askAboutReplay();assert.equal(f.state.RangeAsk,null);assert.equal(f.state.PointAsk,null);assert.equal(f.state.HistoricalAskSeed.nonce,3);assert.equal(f.state.HistoricalAskSeed.sliceKey,"slice");assert.equal(f.state.Playing,false);assert.equal(f.state.TimelineOpen,false);assert.equal(f.calls.at(-1),"ask");
});
test("inadmissible explicit commands leave current context unchanged",()=>{
 for(const [overrides,handler] of [[{selectedRange:null},"askRange"],[{rangeScope:null},"askRange"],[{copilotReview:false},"askSelectedCandle"],[{replay:null},"askAboutReplay"],[{ready:false},"askAboutReplay"],[{result:{lastCloseTime:null}},"askAboutReplay"]]){const f=fixture(overrides);f.handlers[handler](stamp);assert.deepEqual(f.calls,[]);}
});
