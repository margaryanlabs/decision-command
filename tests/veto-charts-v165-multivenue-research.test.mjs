import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {analyzeAutoChart} from "../src/domain/auto-chart-analysis.ts";
import {analyzeChartStructure} from "../src/domain/veto-charts-structure.ts";
import {buildChartIntelligence,chartSliceKey} from "../src/domain/chart-intelligence.ts";
import {buildChartScenarios} from "../src/domain/chart-scenarios.ts";
import {askChartEvidence,runChartTool} from "../src/domain/chart-analyst-tools.ts";
import {chartCandleSourceForSymbol,chartVenueCapabilities}
 from "../src/domain/chart-venue-capabilities.ts";
const BASE=1_780_000_000_000,STEP=3_600_000;
const history=Array.from({length:180},(_,i)=>{
 const c=250+Math.sin(i*.29)*12+i*.02;
 return {openTime:BASE+i*STEP,closeTime:BASE+(i+1)*STEP-1,
   open:c-.5,high:c+1.8,low:c-1.7,close:c+.4,volume:300+i,trades:20};
});
function chart(symbol,provider=chartCandleSourceForSymbol(symbol)){
 const result=analyzeAutoChart(history,"1h",BASE+180*STEP+1500);
 assert.equal(result.status,"READY");
 const structure=analyzeChartStructure(result);
 const asOf=result.lastCloseTime+1;
 const objects=buildChartIntelligence(result,structure,symbol,"1h",asOf,provider);
 return {symbol,interval:"1h",asOf,result,structure,objects,replaying:false,
   selectedObjectId:null,activeScenarioId:null};
}
const read=(name)=>readFileSync(new URL("../"+name,import.meta.url),"utf8");

test("same closed-candle algorithm works for native, verified Binance Spot/USDM, HIP3",()=>{
 for(const symbol of ["BTC","BINANCE:SPOT:BTCUSDT","BINANCE:USDM:BTCUSDT","xyz:AAPL"]){
  const context=chart(symbol);
  const expectedSource=chartCandleSourceForSymbol(symbol);
  assert.ok(context.objects.length>0,"Some evidence must exist");
  assert.ok(context.objects.every(o=>o.source===expectedSource&&o.symbol===symbol));
  const cap=chartVenueCapabilities({symbol,verifiedMarket:true,result:context.result,
    objects:context.objects,requestedSource:expectedSource});
  assert.equal(cap.chart,true);assert.equal(cap.technical,true);
  assert.equal(cap.conditionalScenarios,true);assert.equal(cap.askEvidence,true);
  assert.equal(cap.localMemory,true);
  assert.equal(cap.paperBot,symbol==="BTC","Only the separately verified native paper flow can execute");
  const scenes=buildChartScenarios(context);
  assert.ok(scenes.length>0&&scenes.every(s=>s.contextKey===chartSliceKey(context)));
  assert.ok(scenes.every(s=>s.historicalOutcome===null&&s.source==="RECONSTRUCTED_CANDLE_SLICE"));
  assert.ok(scenes.filter(s=>s.state==="CONDITIONAL").every(s=>
    context.objects.some(o=>o.id===s.evidenceObjectId&&o.source===expectedSource)));
  const tool=runChartTool({name:"get_market_slice"},context);
  assert.equal(tool.status,"OK");
  assert.equal(tool.data.source,expectedSource);
  assert.equal(tool.data.symbol,symbol);
  const ans=askChartEvidence("Какие уровни поддержки?",context,true);
  assert.ok(ans.conclusion.length>5);
  assert.equal(ans.snapshot.symbol,symbol);
  assert.ok(ans.evidenceIds.every(id=>context.objects.some(o=>o.id===id)));
 }
});

test("cannot enable cross-venue scenarios with borrowed Hyperliquid objects",()=>{
 const ctx=chart("BINANCE:USDM:BTCUSDT","Hyperliquid/candleSnapshot");
 const cap=chartVenueCapabilities({symbol:ctx.symbol,verifiedMarket:true,
   result:ctx.result,objects:ctx.objects,requestedSource:"Hyperliquid/candleSnapshot"});
 assert.equal(cap.technical,false);
 assert.equal(cap.reason,"MIXED_SOURCE_EVIDENCE");
 assert.deepEqual(buildChartScenarios(ctx).filter(s=>s.state==="CONDITIONAL"),[]);
 assert.equal(runChartTool({name:"get_market_slice"},ctx).status,"UNAVAILABLE");
});

test("catalog failures, stale candles and incomplete source disable scenario/Ask but not falsely unlock paper",()=>{
 const ctx=chart("BINANCE:SPOT:BTCUSDT");
 const b={symbol:ctx.symbol,verifiedMarket:false,result:ctx.result,
   objects:ctx.objects,requestedSource:"Binance/klines"};
 const unavailable=chartVenueCapabilities(b);
 assert.equal(unavailable.technical,false);
 assert.equal(unavailable.reason,"CATALOG_UNVERIFIED");
 const stale=chartVenueCapabilities({...b,verifiedMarket:true,
   result:{...ctx.result,status:"STALE"}});
 assert.equal(stale.conditionalScenarios,false);
 assert.equal(stale.paperBot,false);
});

test("a corrected candle revision invalidates previous scenario identifiers",()=>{
 const ctx=chart("BINANCE:USDM:BTCUSDT");
 const before=chartSliceKey(ctx);
 const corrected={...ctx, result:{...ctx.result,rows:ctx.result.rows.map((b,i)=>
    i===30?{...b,close:b.close+.17}:b)}};
 assert.notEqual(chartSliceKey(corrected),before);
 for(const s of buildChartScenarios(ctx))assert.equal(s.contextKey,before);
 for(const s of buildChartScenarios(corrected))assert.equal(s.contextKey,chartSliceKey(corrected));
});

test("new consumer research uses genuine evidence tools, not institutional Supabase or live trading",()=>{
 const venueUI=read("src/components/charts/veto-charts-v165-venue-research.tsx");
 const chartUI=read("src/components/charts/veto-charts-experience.tsx");
 const scenario=read("src/domain/chart-scenarios.ts");
 assert.match(venueUI,/askChartEvidence\(text,context,ru\)/);
 assert.match(venueUI,/buildChartScenarios\(context\)/);
 assert.match(venueUI,/BROWSER_LOCAL_ONLY/);
 assert.match(venueUI,/localStorage\.setItem\(KEY,JSON\.stringify\(all\)\)/);
 assert.doesNotMatch(venueUI,/from ["\x27]@\/lib\/supabase|\.rpc\(|fetch\("\/api\/charts-memory"/i);
 assert.match(chartUI,/chartVenueCapabilities\(/);
 assert.match(chartUI,/VetoChartsVenueResearch context=\{context\}/);
 assert.match(chartUI,/!researchOnlySelected && <VetoChartsContextPanel/);
 assert.match(chartUI,/autoTradeOpen && !researchOnlySelected/);
 assert.match(scenario,/o\.source === expectedSource/);
 assert.doesNotMatch(scenario,/o\.source === "Hyperliquid\/candleSnapshot"/);
});
