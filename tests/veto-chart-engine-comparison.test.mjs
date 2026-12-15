import assert from "node:assert/strict";
import test from "node:test";
import {
  comparisonEvidenceAt, comparisonLogicalRange, nativeComparisonWindow,
} from "../review/charts/engine-comparison-interaction.ts";
import { buildEngineComparison, comparisonDeepHistoryLimit, comparisonMediumHistoryLimit } from "../review/charts/engine-comparison-model.ts";

const hour = 3_600_000;
const asOf = Date.UTC(2026, 10, 25, 7);
const rows = Array.from({ length: 241 }, (_, index) => {
  const openTime = asOf - (240 - index) * hour;
  const close = 60_000 + 900 * Math.sin(index / 8);
  const open = 60_000 + 900 * Math.sin((index - 1) / 8);
  return {
    openTime, closeTime: openTime + hour - 1,
    open, high: Math.max(open, close) + 50 + (index % 17),
    low: Math.min(open, close) - 50 - (index % 13),
    close, volume: index + 1, trades: 10,
  };
});

test("comparison keeps verified OHLCV, source and object identities", () => {
  const comparison = buildEngineComparison(rows, asOf);
  assert.equal(comparison.result.status, "READY");
  assert.deepEqual(comparison.result.rows, rows.slice(0, 240));
  assert.ok(comparison.objects.length > 0 && comparison.objects.length <= 12);
  const closeTimes = new Set(comparison.result.rows.map(row => row.closeTime));
  const openTimes = new Set(comparison.result.rows.map(row => row.openTime));
  assert.equal(new Set(comparison.objects.map(object => object.id)).size, comparison.objects.length);
  for (const object of comparison.objects) {
    assert.equal(object.source, "Hyperliquid/candleSnapshot");
    assert.ok(object.confirmedAt < asOf);
    assert.ok(object.candleRefs.every(time => closeTimes.has(time)));
    if (object.line) {
      assert.ok(openTimes.has(object.line.from));
      assert.ok(openTimes.has(object.line.to));
      assert.ok(object.line.from < object.line.to);
    }
  }
  assert.deepEqual(buildEngineComparison(rows.slice(0, 240), asOf), comparison);
});

test("comparison does not draw evidence across an insufficient contiguous suffix", () => {
  const withGap = rows.filter((_, index) => index !== 220);
  const comparison = buildEngineComparison(withGap, asOf);
  assert.equal(comparison.result.status, "INSUFFICIENT");
  assert.deepEqual(comparison.objects, []);
  assert.equal(comparison.result.rows.length, 19);
});

test("deep plot retains 3,000 closed bars while analysis and replay stay bounded", () => {
  const history = Array.from({ length: 3001 }, (_, index) => {
    const pattern = rows[index % 240];
    const openTime = asOf - (3000 - index) * hour;
    return { ...pattern, openTime, closeTime: openTime + hour - 1 };
  });
  const deep = buildEngineComparison(history, asOf, comparisonDeepHistoryLimit);
  assert.equal(deep.plot.rows.length, 3000);
  assert.equal(deep.result.rows.length, 240);
  assert.equal(deep.plot.rows.at(-1).closeTime, asOf - 1);
  const cutoff = asOf - 12 * hour;
  const replay = buildEngineComparison(history, cutoff, comparisonDeepHistoryLimit);
  assert.equal(replay.plot.rows.length, 2988);
  assert.equal(replay.plot.rows.at(-1).closeTime, cutoff - 1);
  assert.ok(replay.objects.every(object => object.confirmedAt < cutoff));
});

test("viewport bridge preserves the historical end and observed count", () => {
  const viewport = nativeComparisonWindow(rows, 59.6, 199.3);
  assert.deepEqual(viewport, { count: 140, endTime: rows[199].closeTime });
  assert.deepEqual(comparisonLogicalRange(rows, viewport), { from: 60, to: 199 });
  assert.deepEqual(nativeComparisonWindow(rows, 200, 244), { count: 41, endTime: null, futureBars: 4 });
  assert.equal(nativeComparisonWindow(rows, 40, 39), null);
});

test("pointer evidence chooses the nearest visible segment or level", () => {
  const candidates = [
    { id: "level", price: 50, confirmedAt: 10, line: null },
    { id: "segment", price: 35, confirmedAt: 20, line: { from: 20, to: 60, startPrice: 35, endPrice: 55 } },
    { id: "future", price: 45, confirmedAt: 30, line: null },
  ];
  const projection = (price, time = 0) => ({ x: time, y: price });
  assert.equal(comparisonEvidenceAt(candidates, {x: 40, y: 45}, 25, projection), "segment");
  assert.equal(comparisonEvidenceAt(candidates, {x: 90, y: 45}, 25, projection), "level");
  assert.equal(comparisonEvidenceAt(candidates, {x: 90, y: 35}, 25, projection), null);
  assert.equal(comparisonEvidenceAt(candidates, {x: 40, y: 45}, 12, projection), "level");
});

test("conditional comparison scenarios retain real source-backed boundaries", () => {
  const model = buildEngineComparison(rows, asOf);
  for (const scenario of model.scenarios) {
    assert.equal(scenario.state, "CONDITIONAL");
    assert.equal(scenario.confirmation, "TWO_FUTURE_CONSECUTIVE_CLOSES");
    assert.equal(scenario.historicalOutcome, null);
    const evidence = model.objects.find(o => o.id === scenario.evidenceObjectId);
    assert.ok(evidence);
    assert.equal(evidence.price, scenario.trigger);
    assert.equal(evidence.source, "Hyperliquid/candleSnapshot");
    assert.ok(evidence.confirmedAt <= asOf);
    if (scenario.opposingEvidenceObjectId) {
      assert.equal(model.objects.find(o => o.id === scenario.opposingEvidenceObjectId)?.price, scenario.invalidation);
    }
  }
  assert.deepEqual(buildEngineComparison(rows.filter((_, i) => i !== 220), asOf).scenarios, []);
});

test("manual annotations project exact observed anchors and keep replay isolated", async () => {
  const { comparisonDrawingPoint, comparisonDrawingProjection } = await import("../review/charts/engine-comparison-drawings.ts");
  const point = comparisonDrawingPoint(rows, 5, 60000);
  assert.deepEqual(point, {time: rows[5].closeTime, price: 60000});
  assert.equal(comparisonDrawingPoint(rows, -1, 60000), null);
  assert.equal(comparisonDrawingPoint(rows, 5, NaN), null);
  const trend = {id:"manual-test",origin:"USER",symbol:"BTC",interval:"1h",kind:"trendline",points:[point,{time:rows[12].closeTime,price:61000}]};
  assert.deepEqual(comparisonDrawingProjection([trend], rows, false), [{id:"manual-test",kind:"trendline",points:[{timestamp:rows[5].openTime,value:60000},{timestamp:rows[12].openTime,value:61000}]}]);
  assert.deepEqual(comparisonDrawingProjection([trend], rows.slice(6), false), []);
  assert.deepEqual(comparisonDrawingProjection([trend], rows, true), []);
  assert.deepEqual(comparisonDrawingProjection([{...trend,hidden:true}], rows, false), []);
  assert.deepEqual(comparisonDrawingProjection([{...trend,symbol:"ETH"}], rows, false), []);
});

test("manual trendline projection preserves anchor order after crossing", async () => {
  const { comparisonDrawingProjection } = await import("../review/charts/engine-comparison-drawings.ts");
  const trend = {id:"reverse",origin:"USER",symbol:"BTC",interval:"1h",kind:"trendline",
    points:[{time:rows[12].closeTime,price:61000},{time:rows[5].closeTime,price:60000}]};
  const projected = comparisonDrawingProjection([trend],rows,false);
  assert.deepEqual(projected[0].points,[{timestamp:rows[12].openTime,value:61000},{timestamp:rows[5].openTime,value:60000}]);
});

test("an aged-out horizontal level remains visible but has no invented editable anchor", async () => {
  const { comparisonDrawingProjection } = await import("../review/charts/engine-comparison-drawings.ts");
  const level = {id:"old-level",origin:"USER",symbol:"BTC",interval:"1h",kind:"horizontal",points:[{time:rows[0].closeTime,price:60000}]};
  const projected = comparisonDrawingProjection([level], rows.slice(1), false);
  assert.equal(projected.length,1);
  assert.equal(projected[0].points[0].value,60000);
  assert.equal(projected[0].points[0].anchorObserved,false);
  assert.equal(comparisonDrawingProjection([level],rows,false)[0].points[0].anchorObserved,undefined);
});

test("professional preview dock retains bounded plot space", async () => {
  const {clampProfessionalDockWidth,professionalDockLimit} = await import("../src/domain/chart-professional-layout.ts");
  assert.equal(professionalDockLimit(1440),460);
  assert.equal(clampProfessionalDockWidth(480,1440),460);
  assert.equal(clampProfessionalDockWidth(460,960),412);
  assert.equal(clampProfessionalDockWidth(150,1440),280);
  assert.equal(clampProfessionalDockWidth(NaN,1440),340);
  assert.equal(professionalDockLimit(NaN),280);
});

test("professional dock geometry remains bounded across admissible desktop work areas", async () => {
  const {clampProfessionalDockWidth} = await import("../src/domain/chart-professional-layout.ts");
  for (let width = 828; width <= 2560; width++) {
    for (const requested of [-20,280,340,460,800,NaN,Infinity]) {
      const dock = clampProfessionalDockWidth(requested,width);
      assert.ok(dock >= 280 && dock <= 460);
      assert.ok(width - dock - 8 >= 540);
    }
  }
});

test("professional desktop minima require at least 828px of actual work area", async () => {
  const {professionalDockLimit} = await import("../src/domain/chart-professional-layout.ts");
  assert.equal(professionalDockLimit(827),280);
  assert.equal(827 - professionalDockLimit(827) - 8,539);
  // Below this threshold the responsive UI must use the non-docked layout.
  // This numeric check is not proof of actual browser fallback.
});

test("renderer bridge preserves registry identity and withholds cross-source or future geometry", async () => {
  const {projectRendererEvidence} = await import("../src/domain/chart-renderer-evidence.ts");
  const model = buildEngineComparison(rows, asOf);
  const object = model.objects.find(o => o.kind === "support_zone" || o.kind === "resistance_zone");
  assert.ok(object, "fixture must yield a real level");
  const context = {symbol:"BTC",interval:"1h",source:"Hyperliquid/candleSnapshot",asOf};
  const original = {...object}; delete original.line;
  const output = projectRendererEvidence(model.result.rows,[original],context);
  assert.deepEqual(output.projected,[{...original,line:null}]);
  assert.deepEqual(output.unsupportedIds,[]);
  assert.deepEqual(output.withheldIds,[]);
  const invalid = [
    {...original,id:"wrong-source",source:"Binance/klines"},
    {...original,id:"wrong-symbol",symbol:"ETH"},
    {...original,id:"wrong-interval",interval:"4h"},
    {...original,id:"future",confirmedAt:asOf},
    {...original,id:"missing-anchor",anchors:[{...original.anchors[0],time:1}]},
    {...original,id:"missing-receipt",candleRefs:[1]},
    {...original,id:"invalid-price",price:NaN},
  ];
  const rejected = projectRendererEvidence(model.result.rows,invalid,context);
  assert.deepEqual(rejected.projected,[]);
  assert.deepEqual(rejected.withheldIds,invalid.map(o=>o.id));
  const unsupported = projectRendererEvidence(model.result.rows,[{...original,id:"swing",kind:"swing"}],context);
  assert.deepEqual(unsupported.unsupportedIds,["swing"]);
  assert.deepEqual(unsupported.projected,[]);
  // A source-backed line uses exact observed opening timestamps, not a local index.
  const first=original.anchors[0], last=model.result.rows.at(-1);
  const line={...original,id:"line",kind:"trendline",endTime:last.closeTime,endPrice:last.close};
  const expectedFrom=model.result.rows.find(row=>row.closeTime===first.time).openTime;
  assert.deepEqual(projectRendererEvidence(model.result.rows,[line],context).projected[0].line,
    {from:expectedFrom,to:last.openTime,startPrice:first.price,endPrice:last.close});
});

test("extended renderer layers use the existing analyzer, exact event geometry and viewport cutoff", async () => {
  const {projectRendererLayers} = await import("../src/domain/chart-renderer-evidence.ts");
  const {buildChartIntelligence} = await import("../src/domain/chart-intelligence.ts");
  const {analyzeChartStructure} = await import("../src/domain/veto-charts-structure.ts");
  const {result} = buildEngineComparison(rows, asOf);
  const objects = buildChartIntelligence(result,analyzeChartStructure(result),"BTC","1h",asOf);
  const context = {symbol:"BTC",interval:"1h",source:"Hyperliquid/candleSnapshot",asOf};
  const full = projectRendererLayers(result,objects,context,result.lastCloseTime);
  assert.ok(full.layers.some(o=>o.kind==="zone"));
  assert.ok(full.layers.some(o=>o.kind==="swing"));
  assert.equal(full.layers.length+full.withheldIds.length,objects.length);
  const byId = new Map(objects.map(o=>[o.id,o]));
  for(const layer of full.layers){
    const object=byId.get(layer.id);
    assert.ok(object);
    assert.equal(layer.confirmedAt,object.confirmedAt);
    if(layer.kind==="swing"){
      assert.equal(layer.at,result.rows.find(r=>r.closeTime===object.anchors[0].time).openTime);
      assert.equal(layer.price,object.anchors[0].price);
    }
    if(layer.kind==="structure"){
      assert.equal(layer.boundaryPrice,object.anchors[0].price);
      assert.equal(layer.closePrice,object.anchors[1].price);
      assert.equal(layer.candidate,object.state==="CANDIDATE");
    }
    if(layer.kind==="fibonacci")
      assert.deepEqual(layer.levels,result.fibonacci.map(f=>({ratio:f.ratio,price:f.price})));
  }
  const cutoff=result.rows[100].closeTime;
  const historical=projectRendererLayers(result,objects,context,cutoff);
  assert.ok(historical.layers.every(o=>o.confirmedAt<=cutoff));
  assert.ok(full.layers.some(o=>o.confirmedAt>cutoff));
  assert.deepEqual(projectRendererLayers(result,objects,context,null).layers,[]);
  assert.deepEqual(projectRendererLayers(result,objects,context,asOf).layers,[]);
  assert.deepEqual(projectRendererLayers({...result,status:"INSUFFICIENT"},objects,context,result.lastCloseTime).layers,[]);
});

test("native extended marks share visible geometry and hit testing without lookahead", async () => {
  const {extendedNativeMarks,extendedMarkHit}=await import("../review/charts/engine-comparison-native-marks.ts");
  const layers=[
    {id:"swing",kind:"swing",at:25,price:30,label:"HH",confirmedAt:40},
    {id:"bos",kind:"structure",from:-20,to:60,boundaryPrice:50,closePrice:45,label:"BOS ↑",candidate:false,confirmedAt:60},
    {id:"shift",kind:"structure",from:10,to:70,boundaryPrice:20,closePrice:10,label:"SHIFT? ↓",candidate:true,confirmedAt:70},
    {id:"fib",kind:"fibonacci",from:15,levels:[{ratio:.5,price:80}],confirmedAt:65},
    {id:"offscreen",kind:"swing",at:150,price:30,label:"LL",confirmedAt:40},
  ];
  const project=(x,y)=>({x,y});
  const before=extendedNativeMarks(layers,59,100,100,project);
  assert.deepEqual(before.map(m=>m.id),["swing"]);
  const current=extendedNativeMarks(layers,70,100,100,project);
  assert.equal(extendedMarkHit(current,{x:25,y:30}),"swing");
  assert.equal(extendedMarkHit(current,{x:0,y:50}),"bos");
  assert.equal(extendedMarkHit(current,{x:90,y:80}),"fib");
  assert.equal(extendedMarkHit(current,{x:70,y:10}),"shift");
  assert.ok(current.filter(m=>m.id==="shift").every(m=>m.candidate));
  assert.ok(!current.some(m=>m.id==="offscreen"));
  assert.equal(extendedMarkHit(before,{x:90,y:80}),null);
  assert.equal(extendedMarkHit(current,{x:95,y:95}),null);
});

test("native study projections preserve canonical values, warmup and closed-only time axis",async()=>{
  const {projectNativeStudies,comparisonStudies}=await import("../review/charts/engine-comparison-studies.ts");
  const {calculateChartStudy}=await import("../src/domain/chart-studies.ts");
  const closed=rows.filter(r=>r.closeTime<asOf);
  const native=projectNativeStudies(rows,hour,comparisonStudies,asOf);
  assert.equal(native.length,10);
  assert.equal(native.filter(s=>s.pane).length,5);
  assert.equal(native.filter(s=>s.histogram).length,1);
  for(const study of comparisonStudies){
    const values=calculateChartStudy(closed,hour,study);
    values.forEach((series,index)=>{
      const actual=native.find(s=>s.id===study.id+":"+study.period+":"+index);
      assert.ok(actual);
      assert.deepEqual(actual.points,closed.map((r,i)=>series[i]==null?{time:r.openTime}:{time:r.openTime,value:series[i]}));
    });
  }
  const earlier=projectNativeStudies(rows,hour,comparisonStudies,asOf-10*hour);
  assert.equal(earlier[0].points.length,closed.length-10);
  assert.deepEqual(earlier[0].points,native[0].points.slice(0,-10));
  assert.deepEqual(projectNativeStudies(rows,hour,[{...comparisonStudies[0],hidden:true}],asOf),[]);
  assert.deepEqual(projectNativeStudies([...rows,rows[0]],hour,comparisonStudies,asOf),[]);
});

test("advanced native drawings preserve canonical anchors and remain hidden in replay",async()=>{
  const {comparisonDrawingProjection}=await import("../review/charts/engine-comparison-drawings.ts");
  const {DRAWING_TOOLS,drawingSegments}=await import("../src/domain/chart-drawings.ts");
  const drawings=Object.entries(DRAWING_TOOLS).map(([kind,spec])=>({
    id:kind,kind,origin:"USER",symbol:"BTC",interval:"1h",
    points:[{time:rows[20].closeTime,price:61000},{time:rows[12].closeTime,price:60000}].slice(0,spec.anchors),
  }));
  const snapshot=JSON.stringify(drawings);
  assert.equal(comparisonDrawingProjection(drawings,rows,false).length,2);
  const native=comparisonDrawingProjection(drawings,rows,false,true);
  assert.equal(native.length,9);
  for(const d of native){
    const original=drawings.find(x=>x.id===d.id);
    assert.deepEqual(d.points,original.points.map(p=>({timestamp:rows.find(r=>r.closeTime===p.time).openTime,value:p.price})));
    const segments=drawingSegments(d.kind,original.points,{left:0,right:100,top:0,bottom:100,x:t=>(t-rows[0].closeTime)/hour,y:p=>(62000-p)/30});
    assert.ok(segments.length>0);
    assert.ok(segments.every(s=>[s.x1,s.x2,s.y1,s.y2].every(Number.isFinite)));
  }
  assert.equal(JSON.stringify(drawings),snapshot);
  assert.deepEqual(comparisonDrawingProjection(drawings,rows,true,true),[]);
  assert.equal(comparisonDrawingProjection([{...drawings[0],locked:true}],rows,false,true)[0].locked,true);
  assert.deepEqual(comparisonDrawingProjection(drawings.filter(d=>d.kind!=="horizontal"),rows.slice(21),false,true),[]);
});

test("terminal native model uses actual symbol, venue, interval and canonical registry",async()=>{
  const {buildTerminalNativeModel}=await import("../src/domain/chart-terminal-native-model.ts");
  const {buildChartIntelligence}=await import("../src/domain/chart-intelligence.ts");
  const {analyzeChartStructure}=await import("../src/domain/veto-charts-structure.ts");
  const {analyzeAutoChart}=await import("../src/domain/auto-chart-analysis.ts");
  const scaled=rows.map((r,i)=>({...r,openTime:asOf-(240-i)*hour*4,closeTime:asOf-(240-i)*hour*4+hour*4-1}));
  const result=analyzeAutoChart(scaled,"4h",asOf);
  assert.equal(result.status,"READY");
  const context={symbol:"ETH",interval:"4h",source:"Binance/klines",asOf};
  const objects=buildChartIntelligence(result,analyzeChartStructure(result),"ETH","4h",asOf,"Binance/klines");
  const native=buildTerminalNativeModel(result,objects,context);
  assert.equal(native.plot,result);
  assert.equal(native.result,result);
  assert.ok(native.objects.length>0);
  assert.ok(native.objects.every(o=>o.symbol==="ETH"&&o.interval==="4h"&&o.source==="Binance/klines"));
  assert.ok(native.extendedLayers.every(l=>objects.some(o=>o.id===l.id)));
  assert.equal(buildTerminalNativeModel(result,[],context).objects.length,0);
  assert.equal(buildTerminalNativeModel({...result,status:"STALE"},objects,context).objects.length,0);
  assert.equal(buildTerminalNativeModel(result,objects,{...context,source:"Hyperliquid/candleSnapshot"}).objects.length,0);
});

test("terminal native drawing scope respects selected market and timeframe",async()=>{
  const {comparisonDrawingProjection}=await import("../review/charts/engine-comparison-drawings.ts");
  const drawing={id:"eth",origin:"USER",symbol:"ETH",interval:"4h",kind:"horizontal",points:[{time:rows[10].closeTime,price:60000}]};
  assert.deepEqual(comparisonDrawingProjection([drawing],rows,false,true),[]);
  assert.equal(comparisonDrawingProjection([drawing],rows,false,true,{symbol:"ETH",interval:"4h"}).length,1);
  assert.deepEqual(comparisonDrawingProjection([drawing],rows,false,true,{symbol:"ETH",interval:"1h"}),[]);
  assert.deepEqual(comparisonDrawingProjection([drawing],rows,true,true,{symbol:"ETH",interval:"4h"}),[]);
});
test("native scenario overlay cannot survive historical pan, replay or mismatched evidence",async()=>{
  const {nativeScenarioOverlay}=await import("../src/domain/chart-terminal-native-model.ts");
  const model=buildEngineComparison(rows,asOf);
  const context={symbol:"BTC",interval:"1h",source:"Hyperliquid/candleSnapshot",asOf};
  const trigger=model.objects.find(o=>o.kind==="support_zone"&&(o.state==="ACTIVE"||o.state==="CONFIRMED")) ??
    model.objects.find(o=>o.kind==="resistance_zone"&&(o.state==="ACTIVE"||o.state==="CONFIRMED"));
  assert.ok(trigger);
  const scenario={id:"test",contextKey:"current",state:"CONDITIONAL",confirmation:"TWO_FUTURE_CONSECUTIVE_CLOSES",
    direction:trigger.kind==="support_zone"?"BELOW":"ABOVE",trigger:trigger.price,invalidation:null,
    evidenceObjectId:trigger.id,opposingEvidenceObjectId:null};
  const latest={count:120,endTime:null};
  const project=(s=scenario,registry=model.objects,ctx=context,key="current",replay=false,viewport=latest)=>
    nativeScenarioOverlay(s,model.result,registry,ctx,key,replay,viewport);
  assert.deepEqual(project(),{id:"test",trigger:trigger.price,invalidation:null,triggerEvidenceId:trigger.id,invalidationEvidenceId:null,direction:scenario.direction,tradeAuthorized:false});
  assert.equal(project({...scenario,trigger:trigger.price+1}),null);
  assert.equal(project({...scenario,invalidation:trigger.price+1}),null);
  assert.equal(project(scenario,[]),null);
  assert.equal(project(scenario,model.objects,{...context,source:"Binance/klines"}),null);
  assert.equal(project(scenario,model.objects,context,"other"),null);
  assert.equal(project(scenario,model.objects,context,"current",true),null);
  assert.equal(project(scenario,model.objects,context,"current",false,{count:120,endTime:rows[120].closeTime}),null);
});

test("terminal forming bar stays display-only and requires exact contiguous source window",async()=>{
  const {nativeFormingCandle}=await import("../src/domain/chart-terminal-native-model.ts");
  const {result}=buildEngineComparison(rows,asOf);
  const forming={row:rows[240],source:"snapshot"};
  const latest={count:120,endTime:null};
  const snapshot=JSON.stringify(result);
  assert.equal(nativeFormingCandle(result,forming,hour,false,latest),forming);
  assert.equal(nativeFormingCandle(result,{...forming,source:"stream"},hour,false,latest)?.source,"stream");
  assert.equal(nativeFormingCandle(result,forming,hour,true,latest),null);
  assert.equal(nativeFormingCandle(result,forming,hour,false,{count:120,endTime:rows[100].closeTime}),null);
  assert.equal(nativeFormingCandle({...result,status:"STALE"},forming,hour,false,latest),null);
  assert.equal(nativeFormingCandle(result,{...forming,row:rows[239]},hour,false,latest),null);
  assert.equal(nativeFormingCandle(result,{...forming,row:{...forming.row,high:0}},hour,false,latest),null);
  assert.equal(nativeFormingCandle(result,{...forming,row:{...forming.row,closeTime:forming.row.closeTime+1}},hour,false,latest),null);
  assert.equal(JSON.stringify(result),snapshot);
});

test("native logical viewport round trip excludes forming slot from closed count and future padding",()=>{
  const latest={count:120,endTime:null};
  const range=comparisonLogicalRange(rows,latest,true);
  assert.equal(range.to,rows.length);
  assert.deepEqual(nativeComparisonWindow(rows,range.from,range.to,true),latest);
  const padded={count:120,endTime:null,futureBars:6};
  const withPad=comparisonLogicalRange(rows,padded,true);
  assert.deepEqual(nativeComparisonWindow(rows,withPad.from,withPad.to,true),padded);
  const historical={count:80,endTime:rows[120].closeTime};
  const prior=comparisonLogicalRange(rows,historical,true);
  assert.equal(prior.to,120);
  assert.deepEqual(nativeComparisonWindow(rows,prior.from,prior.to,true),historical);
  const between={count:80,endTime:rows[120].closeTime+1};
  assert.equal(comparisonLogicalRange(rows,between,true).to,120);
});

test("native drawing creation uses observed anchors, magnet and distinct timestamps",async()=>{
  const {nativeDrawingTap}=await import("../src/domain/chart-terminal-native-model.ts");
  const {result}=buildEngineComparison(rows,asOf);
  const viewport={count:120,endTime:null};
  const a=result.rows.at(-3),b=result.rows.at(-1);
  const point={time:a.closeTime,price:a.close+0.001};
  const first=nativeDrawingTap(result,viewport,"trendline",point,null,true);
  assert.deepEqual(first,{draft:{time:a.closeTime,price:a.close},commit:null});
  assert.deepEqual(nativeDrawingTap(result,viewport,"trendline",point,first.draft,true),first);
  const second={time:b.closeTime,price:b.close};
  assert.deepEqual(nativeDrawingTap(result,viewport,"trendline",second,first.draft,false),{draft:null,commit:[first.draft,second]});
  assert.deepEqual(nativeDrawingTap(result,viewport,"vertical",point,null,true),{draft:null,commit:[first.draft]});
  for(const p of [{time:rows.at(-1).closeTime,price:1},{time:result.rows[0].closeTime,price:1},{time:a.closeTime,price:NaN},null]){
    assert.deepEqual(nativeDrawingTap(result,viewport,"horizontal",p,null,false),{draft:null,commit:null});
  }
  assert.deepEqual(nativeDrawingTap({...result,status:"STALE"},viewport,"horizontal",point,null,false),{draft:null,commit:null});
});

test("native manual hit testing respects anchor geometry, drawing order and plot bounds",async()=>{
  const {nativeDrawingHit}=await import("../review/charts/engine-comparison-drawings.ts");
  const plot={left:0,right:100,top:0,bottom:100,x:t=>t,y:p=>p};
  const level={id:"level",kind:"horizontal",points:[{timestamp:10,value:40}]};
  const trend={id:"trend",kind:"trendline",points:[{timestamp:20,value:20},{timestamp:80,value:80}]};
  const vertical={id:"vertical",kind:"vertical",points:[{timestamp:90,value:50}]};
  const ray={id:"ray",kind:"horizontal-ray",points:[{timestamp:60,value:85}]};
  assert.equal(nativeDrawingHit([level,trend],{x:40,y:40},plot),"trend");
  assert.equal(nativeDrawingHit([level,trend],{x:5,y:42},plot),"level");
  assert.equal(nativeDrawingHit([vertical],{x:89,y:15},plot),"vertical");
  assert.equal(nativeDrawingHit([ray],{x:10,y:85},plot),null);
  assert.equal(nativeDrawingHit([ray],{x:70,y:85},plot),"ray");
  assert.equal(nativeDrawingHit([trend],{x:110,y:100},plot),null);
  assert.equal(nativeDrawingHit([trend],{x:2,y:2},plot),null);
});

test("native plan levels are display-only, positive and withheld in replay or drawing mode",async()=>{
  const {nativePlanLines}=await import("../src/domain/chart-terminal-native-model.ts");
  const {result}=buildEngineComparison(rows,asOf);
  const prices={entry:"60000",stop:"59000",target:"62000"};
  assert.deepEqual(nativePlanLines(result,prices,false,"cursor"),[{level:"entry",price:60000},{level:"stop",price:59000},{level:"target",price:62000}]);
  assert.deepEqual(nativePlanLines(result,{entry:"",stop:"Infinity",target:"-1"},false,"cursor"),[]);
  assert.deepEqual(nativePlanLines(result,prices,true,"cursor"),[]);
  assert.deepEqual(nativePlanLines(result,prices,false,"trendline"),[]);
  assert.deepEqual(nativePlanLines({...result,status:"STALE"},prices,false,"cursor"),[]);
});
test("native HELIX paper mark requires matching Binance USD-M market and observed visible candle",async()=>{
  const {nativeHelixMark}=await import("../src/domain/chart-terminal-native-model.ts");
  const {result}=buildEngineComparison(rows,asOf);
  const row=result.rows.at(-5);
  const context={symbol:"BINANCE:USDM:BTCUSDT",interval:"1h",source:"Binance/klines",asOf};
  const mark={key:"paper",market:context.symbol,time:row.openTime+1000,capturedAt:row.openTime+2000,action:"WAIT",decision:null,version:null,reason:null,paperNet:null};
  const viewport={count:120,endTime:null};
  assert.deepEqual(nativeHelixMark(result,mark,context,false,viewport),{time:row.openTime,action:"WAIT"});
  assert.equal(nativeHelixMark(result,mark,context,true,viewport),null);
  assert.equal(nativeHelixMark(result,mark,{...context,source:"Hyperliquid/candleSnapshot"},false,viewport),null);
  assert.equal(nativeHelixMark(result,{...mark,market:"BINANCE:USDM:ETHUSDT"},context,false,viewport),null);
  assert.equal(nativeHelixMark(result,mark,context,false,{count:40,endTime:result.rows.at(-10).closeTime}),null);
  assert.equal(nativeHelixMark(result,{...mark,action:"LIVE"},context,false,viewport),null);
  assert.equal(nativeHelixMark(result,{...mark,capturedAt:mark.time-1},context,false,viewport),null);
});

test("native linked cursor and replay selection cannot jump to absent or later candles",async()=>{
  const {nativeLinkedCandle,nativeReplayClose}=await import("../src/domain/chart-terminal-native-model.ts");
  const {result}=buildEngineComparison(rows,asOf);
  const viewport={count:40,endTime:result.rows.at(-8).closeTime};
  const row=result.rows.at(-10);
  assert.deepEqual(nativeLinkedCandle(result,viewport,row.openTime+1000),row);
  assert.equal(nativeReplayClose(result,viewport,row.closeTime),row.closeTime);
  assert.equal(nativeReplayClose(result,viewport,row.openTime+1000),null);
  assert.equal(nativeLinkedCandle(result,viewport,result.rows.at(-1).closeTime),null);
  assert.equal(nativeReplayClose(result,viewport,result.rows.at(-1).closeTime),null);
  assert.equal(nativeLinkedCandle(result,viewport,rows.at(-1).closeTime),null);
  assert.equal(nativeReplayClose(result,viewport,rows.at(-1).closeTime),null);
  assert.equal(nativeLinkedCandle({...result,status:"STALE"},viewport,row.closeTime),null);
  assert.equal(nativeReplayClose(result,viewport,null),null);
});

test("native anchored VWAP matches shared study and withholds missing or future anchor",async()=>{
  const {projectNativeStudies}=await import("../review/charts/engine-comparison-studies.ts");
  const {calculateChartStudy}=await import("../src/domain/chart-studies.ts");
  const study={id:"anchored-vwap",period:20,color:"#F5F5F6",dashed:false};
  const anchor=rows[200].closeTime;
  assert.deepEqual(projectNativeStudies(rows,hour,[study],asOf),[]);
  assert.deepEqual(projectNativeStudies(rows,hour,[study],asOf,rows[240].closeTime),[]);
  assert.deepEqual(projectNativeStudies(rows,hour,[study],asOf,anchor+1),[]);
  const projected=projectNativeStudies(rows,hour,[study],asOf,anchor);
  assert.equal(projected.length,1);
  const expected=calculateChartStudy(rows.slice(0,240),hour,study,anchor)[0];
  assert.deepEqual(projected[0].points.map(p=>p.value??null),expected);
  assert.ok(projected[0].points.slice(0,200).every(p=>p.value===undefined));
  const gap=rows.filter((_,i)=>i!==215);
  const points=projectNativeStudies(gap,hour,[study],asOf,anchor)[0].points;
  assert.ok(points.filter(p=>p.time>=rows[216].openTime).every(p=>p.value===undefined));
});

test("comparison pointer resolves actual candle coordinates, excludes axes and invalid positions",async()=>{
  const {workspacePlotBarAt}=await import("../src/domain/chart-workspace.ts");
  const bars=rows.slice(0,4);
  for(let i=0;i<4;i++)assert.equal(workspacePlotBarAt(bars,6+(i+.5)*266/4,60),bars[i]);
  assert.equal(workspacePlotBarAt(bars,6,8),bars[0]);
  assert.equal(workspacePlotBarAt(bars,271.99,111),bars[3]);
  for(const [x,y] of [[0,60],[272,60],[340,60],[50,0],[50,122],[NaN,60],[50,Infinity]])assert.equal(workspacePlotBarAt(bars,x,y),null);
  assert.equal(workspacePlotBarAt([],50,60),null);
});

test("market query retains exact venue identity, pair and multi-token relevance",async()=>{
  const {searchMarkets}=await import("../src/domain/veto-market-catalog.ts");
  const catalog=[
    {coin:"BTC",base:"BTC",quote:"USD",kind:"perp",venue:"Hyperliquid",label:"Bitcoin"},
    {coin:"@107",base:"BTC",quote:"USDC",kind:"spot",venue:"Hyperliquid",label:"Bitcoin"},
    {coin:"BINANCE:SPOT:BTCUSDT",base:"BTC",quote:"USDT",kind:"spot",venue:"Binance",binanceMarket:"spot",binanceSymbol:"BTCUSDT",label:"Bitcoin"},
    {coin:"BINANCE:USDM:BTCUSDT",base:"BTC",quote:"USDT",kind:"perp",venue:"Binance",binanceMarket:"usdm",binanceSymbol:"BTCUSDT",label:"Bitcoin"},
    {coin:"xyz:AAPL",base:"AAPL",quote:"USD",kind:"perp",venue:"Hyperliquid",dex:"xyz",assetClass:"equity",label:"AAPL"},
  ];
  assert.equal(searchMarkets(catalog,"BINANCE:USDM:BTCUSDT")[0].coin,"BINANCE:USDM:BTCUSDT");
  assert.deepEqual(searchMarkets(catalog,"binance btc spot").map(m=>m.coin),["BINANCE:SPOT:BTCUSDT"]);
  assert.deepEqual(searchMarkets(catalog,"BTC / USDC").map(m=>m.coin),["@107"]);
  assert.deepEqual(searchMarkets(catalog,"Apple HIP-3").map(m=>m.coin),["xyz:AAPL"]);
  assert.deepEqual(searchMarkets(catalog,"AAPL spot"),[]);
  assert.deepEqual(searchMarkets(catalog,"unlisted stock"),[]);
});
test("timeframe preferences normalize stored values and keep active interval accessible",async()=>{
  const {normalizeTimeframeFavorites,quickTimeframes,toggleTimeframeFavorite,TERMINAL_TIMEFRAME_GROUPS}=await import("../src/domain/chart-timeframe-preferences.ts");
  assert.deepEqual(normalizeTimeframeFavorites(["4h","1s","4h","5m",null]),["5m","4h"]);
  assert.deepEqual(quickTimeframes(["5m","15m","1h"],"1d",3),["5m","15m","1d"]);
  assert.deepEqual(quickTimeframes([],"4h",3),["4h"]);
  assert.deepEqual(toggleTimeframeFavorite(["5m","4h"],"5m"),["4h"]);
  assert.deepEqual(TERMINAL_TIMEFRAME_GROUPS.flatMap(g=>g.intervals),["5m","15m","1h","4h","1d"]);
});

test("native interval transport capabilities do not invent venue support or fixed calendar buckets",async()=>{
  const {nativeCandleSpan,nativeChartIntervals}=await import("../src/domain/chart-native-intervals.ts");
  const shared=["1m","3m","5m","15m","30m","1h","2h","4h","8h","12h","1d"];
  assert.deepEqual(nativeChartIntervals("hyperliquid"),shared);
  for(const interval of shared){
    assert.equal(nativeCandleSpan("hyperliquid",interval),nativeCandleSpan("binance-spot",interval));
    assert.equal(nativeCandleSpan("hyperliquid",interval),nativeCandleSpan("binance-usdm",interval));
  }
  assert.equal(nativeCandleSpan("hyperliquid","6h"),null);
  assert.equal(nativeCandleSpan("binance-usdm","6h"),21600000);
  for(const unsupported of ["1s","1w","1M","3d","__proto__","constructor","1H"]){
    assert.equal(nativeCandleSpan("hyperliquid",unsupported),null);
    assert.equal(nativeCandleSpan("binance-spot",unsupported),null);
  }
  assert.equal(nativeCandleSpan("unknown","1m"),null);
});

test("anchored study identity survives viewport and closed-window updates but never crosses context",async()=>{
  const {nativeStudyAnchor,nativeStudyAnchorScope}=await import("../src/domain/chart-terminal-native-model.ts");
  const {analyzeAutoChart}=await import("../src/domain/auto-chart-analysis.ts");
  const context={symbol:"BTC",interval:"1h",source:"Hyperliquid/candleSnapshot",asOf};
  const scope=nativeStudyAnchorScope(context,false);
  const result=analyzeAutoChart(rows,"1h",asOf);
  const time=result.rows[100].closeTime;
  const anchor={scope,time};
  assert.equal(nativeStudyAnchor(result,scope,anchor),time);
  assert.equal(nativeStudyAnchorScope({...context,asOf:asOf+hour},false),scope);
  for(const next of [
    nativeStudyAnchorScope({...context,symbol:"ETH"},false),
    nativeStudyAnchorScope({...context,interval:"4h"},false),
    nativeStudyAnchorScope({...context,source:"Binance/klines"},false),
    nativeStudyAnchorScope(context,true)
  ])assert.equal(nativeStudyAnchor(result,next,anchor),null);
  assert.equal(nativeStudyAnchor({...result,rows:result.rows.slice(101)},scope,anchor),null);
  assert.equal(nativeStudyAnchor({...result,status:"STALE"},scope,anchor),null);
  assert.equal(nativeStudyAnchor(result,scope,{scope,time:asOf+hour}),null);
});

test("native fixed forming candle validation shares venue boundaries without admitting unsupported streams",async()=>{
 const {currentHyperliquidCandle,currentBinanceCandle,candleOpenAt,reconcileClosedCandles}=await import("../src/data/market/chart-open-candle.ts");
 const {nativeCandleSpan,nativeChartIntervals}=await import("../src/domain/chart-native-intervals.ts");
 const now=1800000010000;
 for(const interval of nativeChartIntervals("binance-usdm")){
   const span=nativeCandleSpan("binance-usdm",interval),t=candleOpenAt(now,interval);
   const row={s:"BTC",i:interval,t,T:t+span-1,o:"100",h:"102",l:"99",c:"101",v:"5",n:2};
   const expected={openTime:t,closeTime:t+span-1,open:100,high:102,low:99,close:101,volume:5,trades:2};
   const hl={channel:"candle",data:row};
   assert.deepEqual(currentHyperliquidCandle(hl,"BTC",interval,now),interval==="6h"?null:expected);
   for(const venue of ["binance-spot","binance-usdm"]){
     const frame={e:"kline",s:"BTCUSDT",E:now,k:{...row,s:"BTCUSDT",x:false}};
     assert.deepEqual(currentBinanceCandle(frame,"BTCUSDT",interval,now,venue),{row:expected,eventTime:now});
     assert.equal(currentBinanceCandle({...frame,k:{...frame.k,x:true}},"BTCUSDT",interval,now,venue),null);
     assert.equal(currentBinanceCandle({...frame,k:{...frame.k,T:row.T+1}},"BTCUSDT",interval,now,venue),null);
     assert.equal(currentBinanceCandle(frame,"ETHUSDT",interval,now,venue),null);
   }
   const closed={...expected,openTime:t-span,closeTime:t-1};
   assert.equal(reconcileClosedCandles([], [closed],new Map(),interval).accepted,true);
 }
 assert.equal(currentHyperliquidCandle({channel:"candle",data:{}},"BTC","1w",now),null);
 assert.equal(currentBinanceCandle({},"BTCUSDT","1M",now),null);
});

test("provider-native Replay rejects mismatched intervals, duplicate indices and future bars",async()=>{
 const {buildNativeFixedReplayWindow,freezeChartReplayCandles}=await import("../src/domain/auto-chart-replay.ts");
 const {analyzeNativeFixedChart}=await import("../src/domain/auto-chart-analysis.ts");
 const {nativeChartIntervals,nativeCandleSpan}=await import("../src/domain/chart-native-intervals.ts");
 for(const interval of nativeChartIntervals("hyperliquid")){
  const span=nativeCandleSpan("hyperliquid",interval),now=Math.floor(1800000000000/span)*span;
  const rows=Array.from({length:100},(_,i)=>{const openTime=now-(100-i)*span;return {openTime,closeTime:openTime+span-1,open:100+i,high:102+i,low:99+i,close:101+i,volume:5,trades:3}});
  const frozen=freezeChartReplayCandles(rows);
  const replay=buildNativeFixedReplayWindow(frozen,79,now,"hyperliquid",interval);
  assert.equal(replay.candles.length,80);
  assert.equal(replay.asOf,rows[79].closeTime+1);
  assert.equal(analyzeNativeFixedChart(replay.candles,"hyperliquid",interval,replay.asOf).status,"READY");
  assert.equal(buildNativeFixedReplayWindow(frozen,100,now,"hyperliquid",interval).cursor,-1);
  assert.equal(buildNativeFixedReplayWindow([...frozen,frozen.at(-1)],79,now,"hyperliquid",interval).cursor,-1);
  assert.equal(buildNativeFixedReplayWindow([...frozen].reverse(),79,now,"hyperliquid",interval).cursor,-1);
  const invalid=[...frozen.slice(0,-1),{...frozen.at(-1),closeTime:now}];
  assert.equal(buildNativeFixedReplayWindow(invalid,79,now,"hyperliquid",interval).cursor,-1);
  assert.equal(buildNativeFixedReplayWindow(frozen,79,now,"hyperliquid",interval==="1m"?"3m":"1m").cursor,-1);
  rows[79].close=99999;
  assert.notEqual(replay.candles.at(-1).close,99999);
 }
 assert.equal(buildNativeFixedReplayWindow([],0,1800000000000,"hyperliquid","6h").cursor,-1);
});

test("selected candle range and effort context uses the same native fixed timeframe without future evidence",async()=>{
 const {readV61CandleContext}=await import("../src/domain/veto-charts-v61-candle-context.ts");
 const {readV62EffortResult}=await import("../src/domain/veto-charts-v62-effort-result.ts");
 const {nativeChartIntervals,nativeCandleSpan}=await import("../src/domain/chart-native-intervals.ts");
 for(const interval of nativeChartIntervals("binance-usdm")){
  const span=nativeCandleSpan("binance-usdm",interval),now=Math.floor(1800000000000/span)*span;
  const rows=Array.from({length:24},(_,i)=>{const openTime=now-(24-i)*span;return {openTime,closeTime:openTime+span-1,open:100+i,high:102+i,low:99+i,close:101+i,volume:5+i,trades:3}});
  const selected=rows[21].closeTime;
  const context=readV61CandleContext(rows,selected,interval);
  const effort=readV62EffortResult(rows,selected,interval);
  assert.equal(context.history,20);
  assert.equal(effort.history,20);
  assert.deepEqual(context,readV61CandleContext(rows.slice(0,22),selected,interval));
  assert.deepEqual(effort,readV62EffortResult(rows.slice(0,22),selected,interval));
  assert.equal(readV61CandleContext(rows.filter((_,i)=>i!==10),selected,interval),null);
  assert.equal(readV62EffortResult(rows.filter((_,i)=>i!==10),selected,interval),null);
  assert.equal(readV61CandleContext(rows,selected,"constructor"),null);
 }
});

test("native evidence objects and renderer layers retain exact interval and venue identity",async()=>{
 const {buildNativeChartEvidence,projectRendererEvidence}=await import("../src/domain/chart-renderer-evidence.ts");
 const {nativeChartIntervals,nativeCandleSpan}=await import("../src/domain/chart-native-intervals.ts");
 for(const interval of nativeChartIntervals("hyperliquid")){
   const span=nativeCandleSpan("hyperliquid",interval),now=Math.floor(1800000000000/span)*span;
   const rows=Array.from({length:120},(_,i)=>{const openTime=now+(i-120)*span,close=100+Math.sin(i/4)*5+i*.05;return {openTime,closeTime:openTime+span-1,open:close-.1,high:close+.7,low:close-.7,close,volume:50+i,trades:10}});
   const native=buildNativeChartEvidence(rows,"BTC","hyperliquid",interval,now);
   assert.ok(native);
   assert.ok(native.objects.length>0);
   assert.ok(native.projection.layers.length>0);
   const {buildTerminalNativeModel}=await import("../src/domain/chart-terminal-native-model.ts");
   const model=buildTerminalNativeModel(native.result,native.objects,native.context);
   assert.equal(model.plot,native.result);
   assert.ok(model.objects.length+model.extendedLayers.length>0);
   assert.ok(model.objects.every(o=>o.interval===interval&&o.source===native.context.source));
   assert.ok(model.extendedLayers.every(l=>l.confirmedAt<now));
   const {nativeStudyAnchorScope,nativeStudyAnchor,nativeScenarioOverlay,nativeHelixMark}=await import("../src/domain/chart-terminal-native-model.ts");
   const scope=nativeStudyAnchorScope(native.context,false);
   assert.equal(nativeStudyAnchor(native.result,scope,{scope,time:native.result.rows[0].closeTime}),native.result.rows[0].closeTime);
   const otherScope=nativeStudyAnchorScope({...native.context,interval:interval==="1m"?"3m":"1m"},false);
   assert.equal(nativeStudyAnchor(native.result,otherScope,{scope,time:native.result.rows[0].closeTime}),null);
   if(!["5m","15m","1h","4h","1d"].includes(interval)){
     assert.equal(nativeScenarioOverlay({state:"CONDITIONAL",contextKey:"x"},native.result,native.objects,native.context,"x",false,{count:120,endTime:null}),null);
     assert.equal(nativeHelixMark({market:"BTC",time:now-1,capturedAt:now,action:"OPEN"},native.result,native.context,false,{count:120,endTime:null}),null);
   }


   assert.ok(native.objects.every(o=>o.interval===interval&&o.symbol==="BTC"&&o.source==="Hyperliquid/candleSnapshot"&&o.confirmedAt<now&&o.id.includes(":"+interval+":")));
   const wrong=projectRendererEvidence(native.result.rows,native.objects,{...native.context,interval:interval==="1m"?"3m":"1m"},true);
   assert.equal(wrong.projected.length,0);
   assert.equal(wrong.withheldIds.length,native.objects.length);
   assert.equal(buildNativeChartEvidence(rows,"BINANCE:SPOT:BTCUSDT","hyperliquid",interval,now),null);
   assert.equal(buildNativeChartEvidence(rows,"BTC","binance-usdm",interval,now),null);
   assert.equal(buildNativeChartEvidence(rows,"BTC","hyperliquid",interval,now+3*span+90001),null);
 }
});

test("compact owner preview keeps the established primary and mounts experimental renderer only on request",async()=>{
 const {readFileSync}=await import("node:fs");
 const shell=readFileSync("src/components/charts/veto-charts-experience.tsx","utf8");
 const {professionalReviewOptions}=await import("../src/domain/chart-professional-layout.ts");
 const host="veto-chart-professional-review.pages.dev";
 assert.equal(professionalReviewOptions(true,host,"").compareOpen,false);
 assert.equal(professionalReviewOptions(true,host,"?nativeCompare=open").compareOpen,true);
 assert.equal(professionalReviewOptions(true,host,"?professional=1&nativeCanvas=1&nativeCompare=closed").compareOpen,false);
 assert.equal(professionalReviewOptions(true,"localhost","?professional=1&nativeCanvas=1").compareOpen,true);
 assert.equal(professionalReviewOptions(false,host,"?professional=1&nativeCanvas=1").native,false);
 assert.match(shell,/useState\(\(\)=>reviewOptions\.compareOpen\)/);
 assert.match(shell,/aria-expanded=\{nativeComparisonOpen\}/);
 assert.match(shell,/hidden=\{!nativeComparisonOpen\}/);
 assert.match(shell,/nativeComparisonOpen && result.status === "READY"/);
 assert.match(shell,/nativePrimaryActive\?<VetoChartsErrorBoundary/);
 assert.match(shell,/renderNative\(true\)/);
 assert.match(shell,/nativePreview && !nativePrimaryActive && !nativePrimaryRequested && !focus/);
});


test("native drawing appearance separates selection, lock, axis labels and editing",async()=>{
 const {nativeDrawingAppearance}=await import("../review/charts/engine-comparison-drawings.ts");
 assert.deepEqual(nativeDrawingAppearance({id:"a"},null),{selected:false,width:1,dashed:false,axisLabel:false,editable:false});
 assert.deepEqual(nativeDrawingAppearance({id:"a"},"a"),{selected:true,width:2,dashed:false,axisLabel:true,editable:true});
 assert.deepEqual(nativeDrawingAppearance({id:"a",locked:true},"a"),{selected:true,width:2,dashed:true,axisLabel:true,editable:false});
 assert.deepEqual(nativeDrawingAppearance({id:"a",locked:true},"b"),{selected:false,width:1,dashed:true,axisLabel:false,editable:false});
 const {readFileSync}=await import("node:fs");
 const source=readFileSync("review/charts/engine-comparison-lightweight.ts","utf8");
 const start=source.indexOf("function setDrawings(");
 const selectionOnly=source.slice(start,source.indexOf("manualKey=key;",start));
 assert.match(selectionOnly,/JSON\.stringify\(drawings\)/);
 assert.match(selectionOnly,/nativeSelectedDrawing=selectedDrawingId/);
 assert.match(selectionOnly,/manualColorUpdates/);
 assert.doesNotMatch(selectionOnly,/restoreRange|removeSeries|manualDisposers/);
});


test("native study parity covers all seventeen indicators, reference guides and malformed closed bars",async()=>{
 const {projectNativeStudies}=await import("../review/charts/engine-comparison-studies.ts");
 const {CHART_STUDIES,calculateChartStudy,chartStudyReferenceLevels}=await import("../src/domain/chart-studies.ts");
 const closed=rows.slice(0,240);
 assert.equal(CHART_STUDIES.length,17);
 for(const spec of CHART_STUDIES){
   const study={id:spec.id,period:spec.period,color:spec.color,dashed:false};
   const anchor=spec.id==="anchored-vwap"?closed[100].closeTime:null;
   const actual=projectNativeStudies(rows,hour,[study],asOf,anchor);
   const expected=calculateChartStudy(closed,hour,study,anchor);
   assert.equal(actual.length,expected.length,spec.id);
   for(const [i,series] of actual.entries()){
     assert.deepEqual(series.points.map(p=>p.value??null),expected[i],spec.id);
     assert.deepEqual(series.referenceLevels,i===0?chartStudyReferenceLevels(spec.id):[],spec.id);
     assert.ok(series.points.every(p=>p.time<asOf));
   }
 }
 const study={id:"rsi",period:14,color:"#F5F5F6",dashed:false};
 for(const bad of [
   {...closed[20],openTime:closed[20].openTime+1},
   {...closed[20],closeTime:closed[20].closeTime-1},
   {...closed[20],high:0},
   {...closed[20],close:Infinity},
   {...closed[20],volume:-1},
 ]){
   const invalid=closed.map((r,i)=>i===20?bad:r);
   assert.deepEqual(projectNativeStudies(invalid,hour,[study],asOf),[]);
 }
 assert.deepEqual(projectNativeStudies(closed,hour+.5,[study],asOf),[]);
 assert.deepEqual(projectNativeStudies(closed,hour,[study],asOf+.5),[]);
 assert.deepEqual(chartStudyReferenceLevels("rsi"),[30,70]);
 assert.deepEqual(chartStudyReferenceLevels("stoch-rsi"),[20,80]);
 assert.deepEqual(chartStudyReferenceLevels("adx"),[25]);
 assert.deepEqual(chartStudyReferenceLevels("ema"),[]);
});


test("native conditional boundary clicks resolve exact evidence without guessing",async()=>{
 const {nativeScenarioEvidenceAt}=await import("../src/domain/chart-terminal-native-model.ts");
 const overlay={id:"scenario",trigger:100,invalidation:80,triggerEvidenceId:"trigger",invalidationEvidenceId:"stop",direction:"ABOVE",tradeAuthorized:false};
 const project=p=>p;
 assert.equal(nativeScenarioEvidenceAt(overlay,100,project),"trigger");
 assert.equal(nativeScenarioEvidenceAt(overlay,83,project),"stop");
 assert.equal(nativeScenarioEvidenceAt(overlay,90,project),null);
 assert.equal(nativeScenarioEvidenceAt(overlay,90,project,12),null);
 assert.equal(nativeScenarioEvidenceAt(overlay,101,()=>null),null);
 assert.equal(nativeScenarioEvidenceAt(overlay,NaN,project),null);
 assert.equal(nativeScenarioEvidenceAt(null,100,project),null);
 assert.equal(nativeScenarioEvidenceAt({...overlay,tradeAuthorized:true},100,project),null);
 assert.equal(nativeScenarioEvidenceAt({...overlay,invalidation:null,invalidationEvidenceId:null},80,project),null);
 assert.equal(nativeScenarioEvidenceAt({...overlay,invalidation:100},100,project),null);
});


test("native scenario focus preserves explicit evidence selection and clears opposing highlight",async()=>{
 const {nativeEvidenceSelection}=await import("../src/domain/chart-terminal-native-model.ts");
 const overlay={id:"scenario",trigger:100,invalidation:80,triggerEvidenceId:"trigger",invalidationEvidenceId:"stop",direction:"ABOVE",tradeAuthorized:false};
 assert.deepEqual(nativeEvidenceSelection(overlay,null),{selected:"trigger",opposing:"stop"});
 assert.deepEqual(nativeEvidenceSelection(overlay,"trigger"),{selected:"trigger",opposing:"stop"});
 assert.deepEqual(nativeEvidenceSelection(overlay,"stop"),{selected:"stop",opposing:"trigger"});
 assert.deepEqual(nativeEvidenceSelection(overlay,"trend"),{selected:"trend",opposing:null});
 assert.deepEqual(nativeEvidenceSelection(null,"stop"),{selected:"stop",opposing:null});
 assert.deepEqual(nativeEvidenceSelection(null,null),{selected:null,opposing:null});
 assert.deepEqual(nativeEvidenceSelection({...overlay,invalidation:null,invalidationEvidenceId:null},null),{selected:"trigger",opposing:null});
 const {readFileSync}=await import("node:fs");
 const component=readFileSync("src/components/charts/veto-terminal-native-preview.tsx","utf8");
 const renderer=readFileSync("review/charts/engine-comparison-lightweight.ts","utf8");
 assert.match(component,/select\(evidenceSelection.selected,evidenceSelection.opposing\)/);
 assert.match(component,/data-vcp-native-scenario-dismiss onClick=\{props.onScenarioDismiss\}/);
 assert.match(renderer,/activeScenarioOverlay!==null&&confirmedThrough===model.result.lastCloseTime/);
 assert.match(renderer,/lineVisible:visible,axisLabelVisible:visible/);
});


test("live forming candle freshness is independent of heartbeat and disconnect",async()=>{
 const {isFreshChartCandleReceipt}=await import("../src/data/market/chart-open-candle.ts");
 const now=1_800_000_000_000;
 assert.equal(isFreshChartCandleReceipt(now,now,45_000),true);
 assert.equal(isFreshChartCandleReceipt(now-45_000,now,45_000),true);
 assert.equal(isFreshChartCandleReceipt(now-45_001,now,45_000),false);
 assert.equal(isFreshChartCandleReceipt(now+1,now,45_000),false);
 assert.equal(isFreshChartCandleReceipt(0,now,45_000),false);
 assert.equal(isFreshChartCandleReceipt(NaN,now,45_000),false);
 assert.equal(isFreshChartCandleReceipt(now,now,0),false);
 assert.equal(isFreshChartCandleReceipt(now,Infinity,45_000),false);
 const {readFileSync}=await import("node:fs");
 const source=readFileSync("src/components/charts/use-chart-open-candle.ts","utf8");
 const disconnect=source.slice(source.indexOf("const disconnect ="),source.indexOf("const reconnect ="));
 assert.match(disconnect,/newest = null/);
 assert.match(source,/lastAccepted && \(eventTime < lastAccepted.eventTime/);
 assert.match(source,/isFreshChartCandleReceipt\(newest.at,now,socketMaxAge\)/);
 assert.match(source,/phase === "live" && stream\?\.key === key/);
 assert.match(source,/isFreshChartCandleReceipt\(fetchedAt,now,snapshotMaxAge\)/);
});


test("extended research evidence requires exact latest observed close and replay cursor",async()=>{
 const {nativeEvidenceMatchesClose}=await import("../src/domain/chart-renderer-evidence.ts");
 const t=1_800_000_000_000;
 const result={status:"READY",lastCloseTime:t,rows:[{closeTime:t}]};
 assert.equal(nativeEvidenceMatchesClose(result,t,t+1,true),true);
 assert.equal(nativeEvidenceMatchesClose(result,t,t+1000,false),true);
 assert.equal(nativeEvidenceMatchesClose(result,t+60_000,t+60_001,false),false);
 assert.equal(nativeEvidenceMatchesClose(result,t,t+1000,true),false);
 assert.equal(nativeEvidenceMatchesClose(result,t,t,false),false);
 assert.equal(nativeEvidenceMatchesClose({...result,status:"STALE"},t,t+1,true),false);
 assert.equal(nativeEvidenceMatchesClose({...result,rows:[{closeTime:t-1}]},t,t+1,true),false);
 assert.equal(nativeEvidenceMatchesClose(result,undefined,t+1,false),false);
});


test("primary Canvas is explicit, preview-only and falls back for unsupported states",async()=>{
 const {primaryCanvasCandidateAllowed}=await import("../src/domain/chart-professional-layout.ts");
 const ok={professional:true,native:true,requested:true,ready:true,hasVisibleBars:true,verifiedMarket:true,sourceTrusted:true,focused:false,perfProbe:false};
 assert.equal(primaryCanvasCandidateAllowed(ok),true);
 for(const key of ["professional","native","requested","ready","hasVisibleBars","verifiedMarket","sourceTrusted"])
   assert.equal(primaryCanvasCandidateAllowed({...ok,[key]:false}),false,key);
 assert.equal(primaryCanvasCandidateAllowed({...ok,focused:true}),true);
 assert.equal(primaryCanvasCandidateAllowed({...ok,perfProbe:true}),false);
 const {readFileSync}=await import("node:fs");
 const source=readFileSync("src/components/charts/veto-charts-experience.tsx","utf8");
 assert.match(source,/\[nativePrimaryRequested,setNativePrimaryRequested\]=useState\(false\)/);
 assert.match(source,/nativePrimaryActive\?<VetoChartsErrorBoundary[^\n]*onRendererError=\{restoreSvg\}/);
 assert.match(source,/onRendererError=\{primary\?restoreSvg:undefined\}/);
 // Canvas remains active until the user explicitly selects SVG.
 assert.match(source,/nativePrimaryActive&&<button type="button" onClick=\{\(\)=>setNativePrimaryRequested\(false\)\}/);
 assert.match(source,/toolsExpanded&&nativePrimaryActive&&<div[^\n]*data-vcd-settings-page="export"/);
 assert.match(source,/toolsExpanded && !nativePrimaryActive && <div[^\n]*data-chart-export/);
});


test("native live slice replacement retains chart instance and invalidates stale geometry",async()=>{
 const {readFileSync}=await import("node:fs");
 const renderer=readFileSync("review/charts/engine-comparison-lightweight.ts","utf8");
 const start=renderer.indexOf("function replaceClosedModel(");
 assert.ok(start>0);
 const update=renderer.slice(start,renderer.indexOf("  return {\n    replaceClosedModel",start));
 assert.match(update,/model=next/);
 assert.match(update,/candles.setData\(model.plot.rows.map/);
 assert.match(update,/volume.setData\(model.plot.rows.map/);
 assert.match(update,/byTime.clear\(\)/);
 assert.match(update,/formingTime=null;formingRevision=""/);
 assert.match(update,/objectResources.clear\(\);paint.clear\(\)/);
 assert.match(update,/confirmedThrough=0/);
 assert.match(update,/setDrawings\(\[\],null\)/);
 assert.match(update,/setStudies\(\[\],null\)/);
 assert.match(update,/setPlanOverlay\(\[\],null,false/);
 assert.match(update,/restoreRange\(comparisonLogicalRange\(model.plot.rows,viewport\),false\)/);
 assert.doesNotMatch(update,/createChart\(|chart.remove\(/);
 const component=readFileSync("src/components/charts/veto-terminal-native-preview.tsx","utf8");
 assert.match(component,/\[mountKey,props.interactive,props.canEditDrawings\]/);
 assert.match(component,/props.replaying\?sliceRevision:null/);
 assert.match(component,/appliedSlice.current=null;\s*mounted.replaceClosedModel/);
 assert.match(component,/mounted.setStudies\(p.studies,d.anchorTime\)/);
 assert.match(component,/mounted.setDrawings\(d.projected,p.selectedDrawingId\)/);
 assert.match(component,/mounted.setFormingCandle\(d.forming\)/);
 assert.match(component,/appliedSlice.current===latest.current.sliceKey\+"\|"\+latest.current.context.source/);
});


test("primary native focus expands plot without changing engine or hiding overflow",async()=>{
 const {readFileSync}=await import("node:fs");
 const css=readFileSync("src/components/charts/veto-chart-professional-review.css","utf8");
 const section=css.slice(css.indexOf("/* Primary Canvas follows the existing focus surface"));
 assert.match(section,/\.is-focused \[data-vcp-native-primary="true"\] \.vcp-native-follower/);
 assert.match(section,/100dvh - 240px/);
 assert.match(section,/max-width:700px/);
 assert.match(section,/orientation:landscape/);
 assert.doesNotMatch(section,/overflow\s*:\s*hidden|transform\s*:/);
});


test("native pin and pointer captures remain scoped across live revisions",async()=>{
 const {readFileSync}=await import("node:fs");
 const component=readFileSync("src/components/charts/veto-terminal-native-preview.tsx","utf8");
 assert.match(component,/pinned\?\.scope===mountKey\?pinned.time:null/);
 assert.match(component,/pinned.scope!==mountKey\|\|pinnedTime===null/);
 assert.match(component,/scope:mountedKey,time:stamp/);
 assert.match(component,/if\(!p.replaying\)p.onTimeCursor\?\.\(null\)/);
 assert.match(component,/if\(appliedSlice.current!==sliceRevision\|\|!capture/);
 const handles=readFileSync("review/charts/engine-comparison-handles.ts","utf8");
 assert.match(handles,/!selected \|\| button!\.hidden/);
 assert.match(handles,/try\{button!\.setPointerCapture\(event.pointerId\);\}catch\{release\(\);schedule\(\);return;\}/);
 assert.match(handles,/JSON.stringify\(previous\)!==JSON.stringify\(current\)\)release\(\)/);
 assert.match(handles,/id!==drag.id\|\|!previous\|\|!current\|\|!nativeDrawingAppearance\(current,id\).editable/);
});


test("shared evidence receipt refuses foreign, duplicate, future and untrusted evidence",async()=>{
 const {buildNativeChartEvidence,chartTechnicalEvidenceReceipt}=await import("../src/domain/chart-renderer-evidence.ts");
 const evidence=buildNativeChartEvidence(rows,"BTC","hyperliquid","1h",asOf);
 assert.ok(evidence);
 const input={result:evidence.result,context:evidence.context,registry:evidence.objects,visibleClose:evidence.result.lastCloseTime,trusted:true};
 const object=evidence.objects.find(o=>chartTechnicalEvidenceReceipt({...input,selectedId:o.id}));
 assert.ok(object);
 const args={...input,selectedId:object.id};
 const receipt=chartTechnicalEvidenceReceipt(args);
 assert.ok(receipt);
 assert.equal(receipt.tradeAuthorized,false);
 assert.ok(receipt.bars.length>0);
 assert.deepEqual(receipt.bars.map(b=>b.closeTime),[...new Set(object.candleRefs)].sort((a,b)=>a-b));
 assert.equal(chartTechnicalEvidenceReceipt({...args,trusted:false}),null);
 assert.equal(chartTechnicalEvidenceReceipt({...args,visibleClose:null}),null);
 assert.equal(chartTechnicalEvidenceReceipt({...args,context:{...args.context,source:"Binance/klines"}}),null);
 assert.equal(chartTechnicalEvidenceReceipt({...args,registry:[object,object]}),null);
 assert.equal(chartTechnicalEvidenceReceipt({...args,registry:[{...object,state:"BROKEN"}]}),null);
 assert.equal(chartTechnicalEvidenceReceipt({...args,registry:[{...object,asOf:object.asOf+1}]}),null);
 assert.equal(chartTechnicalEvidenceReceipt({...args,registry:[{...object,anchors:object.anchors.map(a=>({...a,index:-1}))}]}),null);
 assert.equal(chartTechnicalEvidenceReceipt({...args,visibleClose:rows[0].closeTime}),null);
 assert.equal(chartTechnicalEvidenceReceipt({...args,result:{...args.result,status:"STALE"}}),null);
});


test("research cockpit stays WAIT and discloses only verified current slice boundaries",async()=>{
 const {buildNativeChartEvidence,chartResearchCockpit,chartTechnicalEvidenceReceipt}=await import("../src/domain/chart-renderer-evidence.ts");
 const e=buildNativeChartEvidence(rows,"BTC","hyperliquid","1h",asOf);
 assert.ok(e);
 const input={result:e.result,context:e.context,registry:e.objects,visibleClose:e.result.lastCloseTime,trusted:true,replaying:false};
 const m=chartResearchCockpit(input);
 assert.equal(m.state,"OBSERVATION");
 assert.equal(m.decision,"WAIT");
 assert.equal(m.tradeAuthorized,false);
 assert.equal(m.observation.close,e.result.latestPrice);
 for(const object of [m.observation.support,m.observation.resistance].filter(Boolean)){
   assert.ok(chartTechnicalEvidenceReceipt({...input,selectedId:object.id}));
 }
 assert.equal(chartResearchCockpit({...input,replaying:true}).state,"REPLAY");
 assert.equal(chartResearchCockpit({...input,visibleClose:rows[0].closeTime}).observation,null);
 assert.equal(chartResearchCockpit({...input,trusted:false}).state,"UNVERIFIED");
 assert.equal(chartResearchCockpit({...input,registry:[]}).observation.support,null);
 assert.equal(chartResearchCockpit({...input,registry:[]}).observation.resistance,null);
 const foreign=chartResearchCockpit({...input,registry:e.objects.map(o=>({...o,symbol:"ETH"}))});
 assert.equal(foreign.observation.support,null);
 assert.equal(foreign.observation.resistance,null);
});


test("research hypotheses require two verified boundaries and never grant execution",async()=>{
 const {researchConditionalCases,buildNativeChartEvidence,chartTechnicalEvidenceReceipt}=await import("../src/domain/chart-renderer-evidence.ts");
 const e=buildNativeChartEvidence(rows,"BTC","hyperliquid","1h",asOf);
 assert.ok(e);
 const input={result:e.result,context:e.context,registry:e.objects,visibleClose:e.result.lastCloseTime,trusted:true,replaying:false};
 const cases=researchConditionalCases(input);
 assert.ok(cases.length===0||cases.length===2);
 for(const item of cases){
   assert.equal(item.tradeAuthorized,false);
   assert.equal(item.confirmation,"TWO_FUTURE_CONSECUTIVE_CLOSES");
   assert.equal(item.horizonBars,12);
   assert.equal(item.origin,e.result.lastCloseTime);
   assert.ok(chartTechnicalEvidenceReceipt({...input,selectedId:item.evidenceId}));
   assert.ok(chartTechnicalEvidenceReceipt({...input,selectedId:item.opposingEvidenceId}));
   assert.ok(item.direction==="ABOVE"?item.trigger>e.result.latestPrice&&item.invalidation<e.result.latestPrice:item.trigger<e.result.latestPrice&&item.invalidation>e.result.latestPrice);
 }
 assert.deepEqual(researchConditionalCases({...input,trusted:false}),[]);
 assert.deepEqual(researchConditionalCases({...input,visibleClose:rows[0].closeTime}),[]);
 assert.deepEqual(researchConditionalCases({...input,registry:e.objects.filter(o=>o.kind!=="support_zone")}),[]);
 assert.deepEqual(researchConditionalCases({...input,registry:e.objects.map(o=>({...o,source:"Binance/klines"}))}),[]);
});


test("research watch freezes evidence and subsequent closes, never authorizes trades",async()=>{
 const {evaluateResearchWatch,advanceResearchWatch}=await import("../src/domain/chart-research-watch.ts");
 const span=60000,origin=span*100-1;
 const bar=(i,close)=>({openTime:origin+span*i-span+1,closeTime:origin+span*i,open:100,high:Math.max(100,close),low:Math.min(100,close),close,volume:10,trades:1});
 const b0=bar(0,100);
 const watch={hypothesis:{symbol:"BTC",interval:"1m",source:"Hyperliquid/candleSnapshot",direction:"ABOVE",origin,trigger:110,invalidation:90,horizonBars:12},venue:"hyperliquid",span,
   frozen:new Map([[origin,[b0.openTime,b0.closeTime,b0.open,b0.high,b0.low,b0.close,b0.volume,b0.trades].join("|")]])};
 const input=(rows,patch={})=>({result:{status:"READY",rows,lastCloseTime:rows.at(-1).closeTime},context:{symbol:"BTC",interval:"1m",source:"Hyperliquid/candleSnapshot",asOf:rows.at(-1).closeTime+1},visibleClose:rows.at(-1).closeTime,trusted:true,replaying:false,...patch});
 const check=(rows,patch={})=>evaluateResearchWatch(watch,input(rows,patch),"hyperliquid");
 const b1=bar(1,111),b2=bar(2,112);
 assert.equal(check([b0]).state,"WATCHING");
 assert.equal(check([b0,b1]).state,"CONFIRMING");
 assert.equal(check([b0,b1,b2]).state,"CONFIRMED");
 assert.equal(check([b0,b1,b2]).confirmedAt,b2.closeTime);
 assert.equal(check([b0,b1,b2]).tradeAuthorized,false);
 assert.equal(check([b0,b1,bar(2,105)]).state,"WATCHING");
 assert.equal(check([b0,bar(1,90)]).state,"INVALIDATED");
 assert.equal(check([b0,...Array.from({length:12},(_,i)=>bar(i+1,100))]).state,"EXPIRED");
 assert.equal(check([b0,b2]).reason,"GAP");
 assert.equal(check([{...b0,volume:11},b1]).reason,"REVISED");
 assert.equal(check([b0],{trusted:false}).reason,"SOURCE");
 assert.equal(check([b0],{replaying:true}).reason,"REPLAY");
 for(const visibleClose of [origin,null,b2.closeTime+span]){
   const historical=input([b0,b1,b2],{visibleClose});
   const withheld=evaluateResearchWatch(watch,historical,"hyperliquid");
   assert.equal(withheld.state,"UNAVAILABLE");
   assert.equal(withheld.reason,"HISTORICAL_VIEW");
   assert.equal(withheld.confirmedAt,null);
   assert.equal(withheld.observed,0);
   assert.deepEqual(withheld.events,[]);
   assert.equal(withheld.tradeAuthorized,false);
   assert.equal(advanceResearchWatch(watch,historical,"hyperliquid"),watch);
 }
 assert.equal(check([b0,b1,b2]).state,"CONFIRMED","return to latest closed candle restores exact evaluation");
 const advanced=advanceResearchWatch(watch,input([b0,b1]),"hyperliquid");
 assert.equal(advanced.frozen.size,2);
 assert.equal(evaluateResearchWatch(advanced,input([b0,{...b1,volume:11},b2]),"hyperliquid").reason,"REVISED");
 assert.equal(watch.frozen.size,1);
});


test("research Decision Memory appends observed transition receipts without rewriting history",async()=>{
 const {appendResearchWatchReceipts}=await import("../src/domain/chart-research-watch.ts");
 const origin={state:"WATCHING",closeTime:1000,reason:"ORIGIN"};
 const first={state:"CONFIRMING",closeTime:2000,reason:"FIRST_CLOSE"};
 const confirmed={state:"CONFIRMED",closeTime:3000,reason:"TWO_CLOSES"};
 const initial=appendResearchWatchReceipts([], [origin],1500);
 assert.deepEqual(initial,[{...origin,observedAt:1500}]);
 const next=appendResearchWatchReceipts(initial,[origin,first,confirmed],4000);
 assert.equal(next.length,3);
 assert.equal(next[0].observedAt,1500);
 assert.equal(next[1].observedAt,4000);
 assert.equal(next[2].observedAt,4000);
 assert.equal(appendResearchWatchReceipts(next,[origin,first,confirmed],5000),next);
 assert.equal(appendResearchWatchReceipts(next,[origin,{...first,reason:"BREAK_FAILED"},confirmed],5000),next);
 assert.equal(appendResearchWatchReceipts(initial,[origin,first],2000),initial);
 assert.equal(appendResearchWatchReceipts(initial,[origin,first],1400),initial);
 assert.equal(appendResearchWatchReceipts(initial,[origin,first,first],4000),initial);
 assert.equal(appendResearchWatchReceipts(initial,[origin],5000),initial);
 assert.equal(initial.length,1);
});


test("research excursion uses only bars after confirmation and stops at terminal event",async()=>{
 const {researchWatchExcursion}=await import("../src/domain/chart-research-watch.ts");
 const span=60000,origin=span*100-1;
 const bar=(i,close,high=Math.max(100,close),low=Math.min(100,close))=>({openTime:origin+span*i-span+1,closeTime:origin+span*i,open:100,high,low,close,volume:10,trades:1});
 const b0=bar(0,100);
 const watch={hypothesis:{symbol:"BTC",interval:"1m",source:"Hyperliquid/candleSnapshot",direction:"ABOVE",origin,trigger:110,invalidation:90,horizonBars:12},venue:"hyperliquid",span,frozen:new Map([[origin,[b0.openTime,b0.closeTime,b0.open,b0.high,b0.low,b0.close,b0.volume,b0.trades].join("|")]])};
 const rows=[b0,bar(1,111),bar(2,112,150,100),bar(3,115,120,105),bar(4,90,115,85),bar(5,200,220,100)];
 const input=(rows,patch={})=>({result:{status:"READY",rows,lastCloseTime:rows.at(-1).closeTime},context:{symbol:"BTC",interval:"1m",source:"Hyperliquid/candleSnapshot",asOf:rows.at(-1).closeTime+1},visibleClose:rows.at(-1).closeTime,trusted:true,replaying:false,...patch});
 assert.equal(researchWatchExcursion(watch,input(rows.slice(0,3)),"hyperliquid"),null);
 const out=researchWatchExcursion(watch,input(rows),"hyperliquid");
 assert.equal(out.bars,2);
 assert.equal(out.referenceClose,112);
 assert.ok(Math.abs(out.favorable-8/112*100)<1e-10);
 assert.ok(Math.abs(out.adverse-27/112*100)<1e-10);
 assert.equal(out.terminal,true);
 assert.equal(out.tradeAuthorized,false);
 assert.equal(out.kind,"PRICE_EXCURSION_ONLY");
 assert.equal(researchWatchExcursion(watch,input(rows,{replaying:true}),"hyperliquid"),null);
 assert.equal(researchWatchExcursion(watch,input(rows,{visibleClose:origin}),"hyperliquid"),null);
 assert.equal(researchWatchExcursion(watch,input(rows,{trusted:false}),"hyperliquid"),null);
 assert.equal(researchWatchExcursion(watch,input([b0,rows[1],rows[2],rows[4]]),"hyperliquid"),null);
});


test("professional Paper review rejects modified scenario and historical or untrusted handoff",async()=>{
 const {buildProfessionalChartPaperReviewReceipt}=await import("../src/domain/veto-charts-v139-paper-review.ts");
 const {buildNativeChartEvidence}=await import("../src/domain/chart-renderer-evidence.ts");
 const {buildChartScenarios}=await import("../src/domain/chart-scenarios.ts");
 const {analyzeChartStructure}=await import("../src/domain/veto-charts-structure.ts");
 const e=buildNativeChartEvidence(rows,"BTC","hyperliquid","1h",asOf);
 assert.ok(e);
 const context={symbol:"BTC",interval:"1h",asOf:e.context.asOf,result:e.result,structure:analyzeChartStructure(e.result),objects:e.objects,replaying:false,selectedObjectId:null,visibleWindow:{lastCloseTime:e.result.lastCloseTime},activeScenarioId:null};
 const scenario=buildChartScenarios(context).find(s=>s.state==="CONDITIONAL");
 assert.ok(scenario);
 assert.equal(buildProfessionalChartPaperReviewReceipt(context,null,true),null);
 assert.equal(buildProfessionalChartPaperReviewReceipt(context,scenario,false),null);
 assert.equal(buildProfessionalChartPaperReviewReceipt({...context,replaying:true},scenario,true),null);
 assert.equal(buildProfessionalChartPaperReviewReceipt({...context,visibleWindow:{lastCloseTime:rows[0].closeTime}},scenario,true),null);
 assert.equal(buildProfessionalChartPaperReviewReceipt(context,{...scenario,trigger:scenario.trigger+1},true),null);
 assert.equal(buildProfessionalChartPaperReviewReceipt(context,{...scenario,opposingEvidenceObjectId:"unknown"},true),null);
 assert.equal(buildProfessionalChartPaperReviewReceipt(context,{...scenario,direction:scenario.direction==="ABOVE"?"BELOW":"ABOVE"},true),null);
});


test("professional Paper review preserves captured slice and separately discloses current chart context",async()=>{
 const {chartPaperReviewContextState,chartPaperReviewContextLabel}=await import("../src/domain/veto-charts-v139-paper-review.ts");
 const receipt=Object.freeze({kind:"VETO_CHARTS_LOCAL_PAPER_REVIEW",symbol:"BTC",interval:"1h",chartSliceKey:"revision-a",closedAt:3600000,capturedAt:3600001,scenarioId:"scenario-a",trigger:100,direction:"ABOVE",source:"VERIFIED_CLOSED_CANDLE_SLICE"});
 const current={symbol:"BTC",interval:"1h",sliceKey:"revision-a",lastClose:3600000,visibleClose:3600000,trusted:true,replaying:false};
 const cases=[
   [{}, "CURRENT_SLICE"],
   [{sliceKey:"revision-b"}, "SLICE_CHANGED"],
   [{sliceKey:"revision-b",lastClose:7200000,visibleClose:7200000}, "SLICE_CHANGED"],
   [{lastClose:7200000,visibleClose:7200000}, "SLICE_CHANGED"],
   [{trusted:false}, "SOURCE_UNAVAILABLE"],
   [{lastClose:null,visibleClose:null}, "SOURCE_UNAVAILABLE"],
   [{lastClose:NaN}, "SOURCE_UNAVAILABLE"],
   [{lastClose:0}, "SOURCE_UNAVAILABLE"],
   [{visibleClose:0}, "HISTORICAL_VIEW"],
   [{visibleClose:null}, "HISTORICAL_VIEW"],
   [{visibleClose:7200000}, "HISTORICAL_VIEW"],
   [{replaying:true}, "REPLAY"],
   [{symbol:"ETH"}, "DIFFERENT_SCOPE"],
   [{interval:"4h"}, "DIFFERENT_SCOPE"],
 ];
 for(const [patch,expected] of cases){
   assert.equal(chartPaperReviewContextState(receipt,{...current,...patch}),expected);
   assert.ok(chartPaperReviewContextLabel(expected,true).length>0);
   assert.ok(chartPaperReviewContextLabel(expected,false).length>0);
 }
 assert.equal(chartPaperReviewContextState(receipt,current),"CURRENT_SLICE");
 assert.equal(receipt.chartSliceKey,"revision-a");
 assert.equal(receipt.closedAt,3600000);
 const {readFileSync}=await import("node:fs");
 const terminal=readFileSync("src/components/charts/veto-charts-experience.tsx","utf8");
 const paper=readFileSync("src/components/charts/veto-auto-paper-live.tsx","utf8");
 assert.match(terminal,/professionalPreview&&paperReview\?chartPaperReviewContextState/);
 assert.match(terminal,/chartReview=\{paperReview\} chartReviewContext=\{paperReviewContext\}/);
 assert.match(paper,/data-v139-chart-context=\{chartReviewContext\?\?undefined\}/);
 assert.match(paper,/chartPaperReviewContextLabel\(chartReviewContext,ru\)/);
 assert.match(paper,/compareChartPaperReview\(chartReview,run\?\?null\)/);
});


test("persisted decision-Paper outcome validates exact server anchor, run ID and ledger counts",async()=>{
 const {parseDecisionPaperOutcome}=await import("../src/domain/veto-decision-paper-outcome.ts");
 const anchor="v175-"+"a".repeat(64),run="12345678-1234-1234-1234-123456789abc";
 const packet={mode:"FORWARD_PAPER",anchor_id:anchor,symbol:"BTC",run_id:run,strategy:"MOMENTUM",status:"RUNNING",observed_at:"2026-11-27T00:00:00Z",fills:3,closed_fills:1,realized_usd:-5,fees_usd:1};
 const output=parseDecisionPaperOutcome(packet,anchor,"BTC");
 assert.ok(output);
 assert.equal(output.run_id,run);
 assert.equal(output.realized_usd,-5);
 assert.equal(output.closed_fills,1);
 assert.equal(Object.hasOwn(output,"anchor_id"),false);
 for(const patch of [
   {mode:"LIVE"},{anchor_id:"v175-"+"b".repeat(64)},{symbol:"ETH"},
   {run_id:"-".repeat(36)},{strategy:"UNKNOWN"},{status:"UNKNOWN"},{observed_at:"invalid"},
   {fills:-1},{fills:1.5},{fills:Number.MAX_SAFE_INTEGER+1},{closed_fills:-1},
   {closed_fills:4},{closed_fills:.5},{realized_usd:Infinity},{fees_usd:-1},{fees_usd:NaN},
 ])assert.equal(parseDecisionPaperOutcome({...packet,...patch},anchor,"BTC"),null);
 assert.equal(parseDecisionPaperOutcome(packet,"local-scenario","BTC"),null);
 assert.equal(parseDecisionPaperOutcome(packet,anchor,"SOL"),null);
 assert.equal(parseDecisionPaperOutcome(null,anchor,"BTC"),null);
 assert.equal(parseDecisionPaperOutcome([packet],anchor,"BTC"),null);
 assert.ok(parseDecisionPaperOutcome({...packet,fills:0,closed_fills:0,observed_at:null,realized_usd:0,fees_usd:0},anchor,"BTC"));
 const {readFileSync}=await import("node:fs");
 const source=readFileSync("src/components/charts/veto-decision-paper-link.tsx","utf8");
 assert.match(source,/key=\{JSON.stringify\(\[props.anchor,props.instrument,props.momentum,props.breakout\]\)\}/);
 assert.match(source,/pending.current\?\.abort\(\)/);
 assert.match(source,/if \(!isCurrent\(\)\) throw Error\("REQUEST_RETIRED"\)/);
 assert.match(source,/if \(request !== generation.current\) return/);
 assert.match(source,/after.data.user\?\.id !== before.data.user.id/);
 assert.match(source,/parseDecisionPaperOutcome\(result.data, anchor, symbol\)/);
 assert.match(source,/!loaded \|\| outcome \|\| !eligible/);
 assert.match(source,/vc_chart_decision_paper_outcome/);
 assert.match(source,/vc_chart_start_decision_paper/);
});


test("VETO LIVE independently expires stale trades and book while transport stays connected",async()=>{
 const {liveMarketStampCurrent}=await import("../src/domain/veto-live-market.ts");
 const {connectVetoLiveMarket}=await import("../src/data/market/veto-live-market-stream.ts");
 const now=1800000000000;
 for(const [stamp,expected] of [[now,true],[now-15000,true],[now-15001,false],[now+5000,true],[now+5001,false],[null,false],[0,false],[NaN,false],[now+.1,false]])assert.equal(liveMarketStampCurrent(stamp,now),expected);
 assert.equal(liveMarketStampCurrent(now,NaN),false);
 const names=["window","document","navigator","WebSocket"],descriptors=names.map(n=>Object.getOwnPropertyDescriptor(globalThis,n));
 const originalNow=Date.now;
 let clock=now,tick,latest,socket,connections=0;
 const events=new Map();
 const target={addEventListener:(n,f)=>events.set(n,f),removeEventListener:n=>events.delete(n)};
 class Socket{
   constructor(){socket=this;connections++;}
   send(){}
   close(){}
   emit(packet){this.onmessage?.({data:JSON.stringify(packet)});}
 }
 const values=[{...target,setInterval:f=>(tick=f,1),clearInterval(){},setTimeout(){return 2},clearTimeout(){}},
   {...target,visibilityState:"visible"},{onLine:true},Socket];
 let stop;
 try{
   names.forEach((name,i)=>Object.defineProperty(globalThis,name,{configurable:true,writable:true,value:values[i]}));
   Date.now=()=>clock;
   stop=connectVetoLiveMarket("BTC","USD",state=>{latest=state});
   socket.onopen();
   const trade=(tid,time=clock,side="B")=>socket.emit({channel:"trades",data:[{coin:"BTC",side,px:"100",sz:"2",time,tid}]});
   const book=()=>socket.emit({channel:"l2Book",data:{coin:"BTC",time:clock,levels:[[{px:"99",sz:"10"}],[{px:"101",sz:"10"}]]}});
   trade(1);book();tick();
   assert.equal(latest.status,"LIVE");
   assert.equal(latest.session.tradeCount,1);
   clock+=10000;book();tick();
   assert.equal(latest.status,"LIVE");
   clock+=5001;book();tick();
   assert.equal(latest.status,"DEGRADED");
   assert.equal(latest.tradesCurrent,false);
   assert.equal(latest.bookCurrent,true);
   assert.equal(latest.trades.length,0);
   assert.equal(latest.tradeCount,0);
   assert.equal(latest.session.startedAt,null);
   assert.equal(latest.session.buyQuote,0);
   trade(2,clock-16000);tick();
   assert.equal(latest.tradesCurrent,false);
   trade(3);tick();
   assert.equal(latest.status,"LIVE");
   assert.equal(latest.session.tradeCount,1);
   assert.equal(latest.session.startedAt,clock);
   assert.equal(latest.session.buyQuote,200);
   clock+=10000;trade(4);tick();
   clock+=5001;trade(5);tick();
   assert.equal(latest.tradesCurrent,true);
   assert.equal(latest.bookCurrent,false);
   assert.equal(latest.book,null);
   assert.equal(latest.bookHistory.length,0);
   assert.equal(latest.depthFrames.length,0);
   book();tick();
   assert.equal(latest.bookHistory.length,1);
   assert.equal(latest.status,"LIVE");
   assert.equal(connections,1,"independent source gaps do not fabricate a reconnect");
   const queued=socket.onmessage;
   stop();stop=undefined;
   const before=latest;
   queued({data:JSON.stringify({channel:"trades",data:[{coin:"BTC",side:"B",px:"100",sz:"2",time:clock,tid:6}]})});
   assert.equal(latest,before);
 }finally{
   stop?.();Date.now=originalNow;
   names.forEach((name,i)=>{if(descriptors[i])Object.defineProperty(globalThis,name,descriptors[i]);else delete globalThis[name];});
 }
});


test("VETO LIVE pairs only contemporaneous same-market executions before the book snapshot",async()=>{
 const {derivePairedLivePulse}=await import("../src/domain/veto-live-pulse.ts");
 const now=1800000000000,bookAt=now-1000;
 const level=(price,size)=>({price,size,quoteNotional:price*size});
 const book={symbol:"BTC",observedAt:bookAt,bids:[level(99,100)],asks:[level(101,10)]};
 const trade=(id,time,side="B",symbol="BTC",size=1)=>({id,time,side,symbol,price:100,size,quoteNotional:100*size});
 const rows=[trade("a",bookAt-3000),trade("b",bookAt-2000),trade("c",bookAt-1000)];
 const input={symbol:"BTC",now,tradesCurrent:true,bookCurrent:true,book,prints:rows};
 const evaluate=patch=>derivePairedLivePulse({...input,...patch});
 const result=evaluate({});
 assert.equal(result.state,"PAIRED");
 assert.equal(result.pulse.kind,"BUY_ALIGNED");
 assert.equal(result.tradeCount,3);
 assert.equal(result.pairLagMs,1000);
 assert.equal(result.tradeAuthorized,false);
 assert.equal(result.windowMs,15000);
 assert.equal(evaluate({prints:[...rows,trade("later",now,"A","BTC",1000)]}).pulse.kind,"BUY_ALIGNED");
 assert.equal(evaluate({prints:[...rows,trade("other",bookAt,"A","ETH",1000)]}).tradeCount,3);
 assert.equal(evaluate({prints:[...rows,trade("stale",now-15001,"A","BTC",1000)]}).tradeCount,3);
 assert.equal(evaluate({prints:[...rows,rows[0]]}).tradeCount,3);
 assert.equal(evaluate({prints:[...rows,{...rows[0],side:"A"}]}).state,"INSUFFICIENT_SAMPLE");
 assert.equal(evaluate({prints:[...rows,{...trade("bad",bookAt),quoteNotional:999999}]}).tradeCount,3);
 assert.equal(evaluate({prints:[trade("a",bookAt-8000),trade("b",bookAt-7000),trade("c",bookAt-5001)]}).state,"UNPAIRED");
 assert.equal(evaluate({prints:[trade("a",bookAt-8000),trade("b",bookAt-7000),trade("c",bookAt-5000)]}).state,"PAIRED");
 assert.equal(evaluate({prints:rows.slice(0,2)}).state,"INSUFFICIENT_SAMPLE");
 assert.equal(evaluate({prints:[]}).pulse.kind,"UNAVAILABLE");
 assert.equal(evaluate({prints:[trade("after",now)]}).state,"UNPAIRED");
 assert.equal(evaluate({tradesCurrent:false}).state,"NO_CURRENT_TRADES");
 assert.equal(evaluate({bookCurrent:false}).state,"NO_CURRENT_BOOK");
 assert.equal(evaluate({book:{...book,symbol:"ETH"}}).state,"NO_CURRENT_BOOK");
 assert.equal(evaluate({book:{...book,observedAt:now-15001}}).state,"NO_CURRENT_BOOK");
 assert.equal(evaluate({prints:rows.map(t=>({...t,side:"A"}))}).pulse.kind,"DIVERGENT");
 assert.equal(evaluate({prints:rows.map(t=>({...t,side:"A"})),book:{...book,bids:[level(99,10)],asks:[level(101,100)]}}).pulse.kind,"SELL_ALIGNED");
 assert.equal(evaluate({book:{...book,bids:[level(99,10)],asks:[level(101,10)]}}).pulse.kind,"MIXED");
});


test("liquidity dynamics uses common exact prices and does not turn absent quotes into zero depth",async()=>{
 const {deriveLiquidityDynamics}=await import("../src/domain/veto-charts-v71-liquidity.ts");
 const now=1800000000000;
 const level=(price,size)=>({price,size,quoteNotional:price*size});
 const book=(offset,bidSize,askSize)=>({symbol:"BTC",observedAt:now+offset,bids:[level(999, bidSize),level(998,100)],asks:[level(1001,askSize),level(1002,100)]});
 const books=[book(-3000,100,100),book(-2000,180,50),book(-1000,250,20)];
 const input={symbol:"BTC",quote:"USD",now,connected:true,bookCurrent:true,books};
 const evaluate=patch=>deriveLiquidityDynamics({...input,...patch});
 const out=evaluate({});
 assert.equal(out.state,"OBSERVED");
 assert.equal(out.spanMs,2000);
 assert.equal(out.tradeAuthorized,false);
 assert.equal(out.bid.state,"EXPANDED");
 assert.equal(out.ask.state,"CONTRACTED");
 assert.equal(out.bid.matchedLevels,2);
 assert.equal(out.bid.firstQuote,199700);
 assert.equal(out.bid.lastQuote,349550);
 assert.equal(out.bid.changeQuote,149850);
 assert.equal(out.ask.changeQuote,-80080);
 assert.equal(out.bid.minQuote,out.bid.firstQuote);
 assert.equal(out.bid.maxQuote,out.bid.lastQuote);
 const reversed=evaluate({books:[book(-3000,100,100),book(-2000,300,100),book(-1000,100,100)]});
 assert.equal(reversed.bid.state,"MIXED");
 assert.equal(reversed.bid.changePct,0);
 assert.equal(reversed.ask.state,"STABLE");
 const disappearing=books.map((b,i)=>i===1?{...b,bids:[level(998,100)]}:b);
 const partial=evaluate({books:disappearing});
 assert.equal(partial.bid.matchedLevels,1);
 assert.equal(partial.bid.changeQuote,0);
 assert.equal(partial.bid.state,"STABLE");
 const noBid=books.map((b,i)=>i===1?{...b,bids:[level(997,100)]}:b);
 assert.equal(evaluate({books:noBid}).bid,null);
 const noCommon=books.map((b,i)=>i===1?{...b,bids:[level(997,100)],asks:[level(1003,100)]}:b);
 assert.equal(evaluate({books:noCommon}).reason,"NO_COMMON_LEVELS");
 assert.equal(evaluate({books:books.map((b,i)=>({...b,observedAt:now-3+i}))}).reason,"SHORT_SPAN");
 assert.equal(evaluate({books:[books[1],books[0],books[2]]}).reason,"INVALID_BOOKS");
 assert.equal(evaluate({books:[{...books[0],symbol:"ETH"},...books.slice(1)]}).state,"WITHHELD");
 assert.equal(evaluate({bookCurrent:false}).state,"WITHHELD");
 assert.equal(evaluate({connected:false}).state,"WITHHELD");
 assert.equal(evaluate({quote:"BTC"}).state,"WITHHELD");
 assert.equal(evaluate({now:now+20000}).state,"WITHHELD");
 assert.equal(evaluate({books:books.slice(1)}).state,"WITHHELD");
});


test("sampled L2 anomalies use actual time-spaced snapshots and explicit thresholds",async()=>{
 const {selectLiquidityDynamicsBooks,deriveLiquidityAnomalies}=await import("../src/domain/veto-charts-v71-liquidity.ts");
 const now=1800000000000;
 const level=(price,size)=>({price,size,quoteNotional:price*size});
 const book=(offset,bidSize=100,askSize=100,bid=999,ask=1001)=>({symbol:"BTC",observedAt:now+offset,bids:[level(bid,bidSize),level(998,100)],asks:[level(ask,askSize),level(1002,100)]});
 const old=book(-7000),middle=book(-4000,180,50),latest=book(-1000,250,20);
 const input={symbol:"BTC",now,bookCurrent:true,latest,retained:[old,middle,book(-1500),latest]};
 const pick=patch=>selectLiquidityDynamicsBooks({...input,...patch});
 assert.deepEqual(pick({}),[old,middle,latest]);
 assert.deepEqual(pick({retained:[old,middle]}),[old,middle,latest]);
 assert.deepEqual(pick({retained:[book(-17000),middle,latest]}),[middle,latest]);
 assert.deepEqual(pick({retained:[book(-1800),book(-1600),latest]}),[latest]);
 assert.deepEqual(pick({retained:[middle,old,latest]}),[]);
 assert.deepEqual(pick({retained:[old,{...middle,symbol:"ETH"},latest]}),[]);
 assert.deepEqual(pick({retained:[old,middle,book(0)]}),[]);
 assert.deepEqual(pick({latest:{...latest,symbol:"ETH"}}),[]);
 assert.deepEqual(pick({bookCurrent:false}),[]);
 const evalEvents=books=>deriveLiquidityAnomalies({symbol:"BTC",quote:"USD",now,connected:true,bookCurrent:true,books});
 const events=evalEvents(pick({}));
 assert.deepEqual(events.map(x=>x.kind),["BID_DEPTH_EXPANSION","ASK_DEPTH_CONTRACTION"]);
 assert.equal(events[0].from,199700);
 assert.equal(events[0].to,349550);
 assert.equal(events[0].observedAt,latest.observedAt);
 assert.deepEqual(evalEvents([old,book(-4000,300),book(-1000)]).map(x=>x.kind),["BID_DEPTH_REVERSAL"]);
 assert.deepEqual(evalEvents([old,book(-4000),book(-1000)]),[]);
 assert.deepEqual(evalEvents([book(-1800),book(-1500,300),latest]),[]);
 assert.deepEqual(evalEvents([old,middle]),[]);
 assert.deepEqual(evalEvents([old,{...middle,symbol:"ETH"},latest]),[]);
 assert.deepEqual(evalEvents([book(-18000),middle,latest]),[]);
 const spreadBook=(offset,bid,ask)=>({symbol:"BTC",observedAt:now+offset,bids:[level(bid,100)],asks:[level(ask,100)]});
 const widen=evalEvents([spreadBook(-7000,999.9,1000.1),spreadBook(-4000,999.8,1000.2),spreadBook(-1000,999,1001)]);
 assert.equal(widen.length,1);
 assert.equal(widen[0].kind,"SPREAD_WIDENING");
 assert.equal(widen[0].unit,"BPS");
 assert.ok(widen[0].to>widen[0].from*2);
 assert.deepEqual(evalEvents([spreadBook(-7000,999,1001),spreadBook(-4000,999.8,1000.2),spreadBook(-1000,999,1001)]),[]);
});


test("observed volume compares equal completed windows and withholds missing or invalid samples",async()=>{
 const {deriveLiveVolume}=await import("../src/domain/veto-live-volume.ts");
 const now=1800000000000,to=now-5000,from=to-5000,start=from-40000;
 const bucket=(time,buy,count,sell=0)=>({second:time/1000,buy,sell,count});
 const baseline=Array.from({length:8},(_,i)=>bucket(start+i*5000,4000,2));
 const recent=bucket(from,12000,6);
 const input={now,latestTradeAt:now-100,startedAt:start,tradesCurrent:true,quote:"USD",buckets:[...baseline,recent]};
 const calc=patch=>deriveLiveVolume({...input,...patch});
 const out=calc({});
 assert.equal(out.state,"OBSERVED");
 assert.equal(out.from,from);
 assert.equal(out.to,to);
 assert.equal(out.baselineQuote,4000);
 assert.equal(out.baselineCount,2);
 assert.equal(out.volumeRatio,3);
 assert.equal(out.countRatio,3);
 assert.equal(out.volumeBurst,true);
 assert.equal(out.countBurst,true);
 assert.equal(out.tradeAuthorized,false);
 assert.equal(calc({buckets:[...baseline,bucket(from,11999,6)]}).volumeBurst,false);
 assert.equal(calc({buckets:[...baseline,bucket(from,12000,5)]}).countBurst,false);
 assert.equal(calc({buckets:[...baseline,bucket(from,12000,2)]}).volumeBurst,false);
 assert.equal(calc({buckets:[...baseline,bucket(from,9000,10)]}).countBurst,true);
 assert.equal(calc({buckets:[...baseline,bucket(from,9000,10)]}).volumeBurst,false);
 assert.equal(calc({buckets:[...baseline.slice(1),recent]}).reason,"INSUFFICIENT_SAMPLE");
 assert.equal(calc({buckets:baseline}).reason,"INSUFFICIENT_SAMPLE");
 assert.equal(calc({buckets:[...baseline,recent,recent]}).reason,"INVALID_SAMPLE");
 assert.equal(calc({buckets:[...baseline,{...recent,buy:NaN}]}).reason,"INVALID_SAMPLE");
 assert.equal(calc({buckets:[...baseline,{...recent,sell:-1}]}).reason,"INVALID_SAMPLE");
 assert.equal(calc({buckets:[...baseline,{...recent,count:1.5}]}).reason,"INVALID_SAMPLE");
 assert.equal(calc({buckets:[...baseline,recent,bucket(to,999999,999)]}).volumeRatio,3);
 assert.equal(calc({buckets:[...baseline,recent,bucket(from+1000,4000,2)]}).volumeRatio,4);
 assert.equal(calc({buckets:[...baseline.slice(0,7),bucket(start+35000,1000000,1000),recent]}).baselineQuote,4000);
 assert.equal(calc({startedAt:start+1}).reason,"WARMUP");
 assert.equal(calc({startedAt:null}).reason,"WARMUP");
 assert.equal(calc({latestTradeAt:now-15001}).reason,"NO_CURRENT_TRADES");
 assert.equal(calc({tradesCurrent:false}).reason,"NO_CURRENT_TRADES");
 assert.equal(calc({quote:"BTC"}).reason,"UNSUPPORTED_QUOTE");
 assert.equal(calc({quote:"USDC"}).state,"OBSERVED");
 assert.equal(calc({buckets:[...baseline,recent,bucket(from-45000,1,1)]}).volumeRatio,3);
});


test("relative performance uses only exact consecutive closed timestamps and return correlation",async()=>{
 const {compareClosedChartReturns}=await import("../src/domain/chart-relative-performance.ts");
 const span=60000,base=1800000000000;
 const logSteps=[.01,-.02,.03,.005,-.01,.04,-.03,.02,-.005,.012,.02,-.01];
 const series=(mult=1,initial=100)=>{
   let close=initial;
   return [0,...logSteps].map((step,i)=>{
     close*=Math.exp(step*mult);
     return {openTime:base+i*span,closeTime:base+(i+1)*span-1,close};
   });
 };
 const a=series(),b=series(2,500),c=series(-1,300);
 const input={primary:a,secondary:b,primaryInterval:"1m",secondaryInterval:"1m",asOf:base+13*span};
 const calc=patch=>compareClosedChartReturns({...input,...patch});
 const out=calc({});
 assert.equal(out.state,"OBSERVED");
 assert.equal(out.bars,13);
 assert.equal(out.returns,12);
 assert.equal(out.from,a[0].closeTime);
 assert.equal(out.to,a.at(-1).closeTime);
 assert.ok(Math.abs(out.correlation-1)<1e-10);
 assert.ok(Math.abs(out.primaryPct-(a.at(-1).close/a[0].close-1)*100)<1e-10);
 assert.ok(Math.abs(out.differencePp-(out.secondaryPct-out.primaryPct))<1e-10);
 assert.equal(out.tradeAuthorized,false);
 assert.ok(Math.abs(calc({secondary:c}).correlation+1)<1e-10);
 assert.equal(calc({secondary:series(0)}).correlation,null);
 assert.equal(calc({secondaryInterval:"5m"}).reason,"INTERVAL_MISMATCH");
 assert.equal(calc({secondary:b.slice(4)}).reason,"INSUFFICIENT_MATCHED_BARS");
 assert.equal(calc({secondary:b.filter((_,i)=>i!==5)}).reason,"INSUFFICIENT_MATCHED_BARS");
 assert.equal(calc({secondary:b.slice(1)}).bars,12);
 assert.equal(calc({secondary:b.filter((_,i)=>i!==1)}).bars,11);
 assert.equal(calc({asOf:a[11].closeTime}).to,a[10].closeTime);
 assert.equal(calc({asOf:a[10].closeTime}).reason,"INSUFFICIENT_MATCHED_BARS");
 assert.equal(calc({secondary:b.map(x=>({...x,openTime:x.openTime+60*span,closeTime:x.closeTime+60*span}))}).reason,"NO_OVERLAP");
 assert.equal(calc({secondary:[...b,b.at(-1)]}).reason,"INVALID_SERIES");
 assert.equal(calc({secondary:[...b].reverse()}).reason,"INVALID_SERIES");
 assert.equal(calc({secondary:[{...b[0],close:0},...b.slice(1)]}).reason,"INVALID_SERIES");
 assert.equal(calc({secondary:[{...b[0],closeTime:b[0].closeTime-1},...b.slice(1)]}).reason,"INVALID_SERIES");
 assert.equal(calc({asOf:NaN}).reason,"INVALID_SERIES");
});


test("workspace one-shot alignment preserves independent markets, studies and inactive layouts",async()=>{
 const {alignWorkspaceComparison}=await import("../src/domain/chart-workspace.ts");
 const original={size:4,linked:false,layouts:{2:[{market:"BTC",interval:"1h"}],4:[
 {market:"ETH",interval:"5m",bars:18,study:"ema20",end:299999},
 {market:null,interval:"15m",bars:30,study:"sma50",end:899999},
 {market:"SOL",interval:"1h",end:3599999}]}};
 const aligned=alignWorkspaceComparison(original,{kind:"INTERVAL",interval:"15m"});
 assert.deepEqual(aligned.layouts[4].map(p=>p.interval),["15m","15m","15m"]);
 assert.deepEqual(aligned.layouts[4].map(p=>p.market),["ETH",null,"SOL"]);
 assert.deepEqual(aligned.layouts[4].map(p=>p.study),["ema20","sma50",undefined]);
 assert.deepEqual(aligned.layouts[4].map(p=>p.end),[undefined,899999,undefined]);
 assert.equal(aligned.layouts[2],original.layouts[2]);
 assert.equal(aligned.linked,false);
 assert.equal(original.layouts[4][0].interval,"5m");
 const range=alignWorkspaceComparison(aligned,{kind:"RANGE",bars:60});
 assert.deepEqual(range.layouts[4].map(p=>p.bars),[60,60,60]);
 assert.equal(range.layouts[4][1].end,899999);
 const latest=alignWorkspaceComparison(range,{kind:"LATEST"});
 assert.ok(latest.layouts[4].every(p=>p.end===undefined));
 assert.equal(latest.layouts[2],original.layouts[2]);
 assert.equal(alignWorkspaceComparison(original,{kind:"RANGE",bars:100}),original);
 assert.equal(alignWorkspaceComparison(original,{kind:"INTERVAL",interval:"1s"}),original);
 const single={...original,size:1};
 assert.equal(alignWorkspaceComparison(single,{kind:"LATEST"}),single);
});


test("comparison source planning shares only exact verified market and timeframe",async()=>{
 const {planWorkspaceComparisonSources}=await import("../src/domain/chart-workspace.ts");
 const btc={coin:"BTC",base:"BTC",quote:"USD",kind:"perp",venue:"Hyperliquid"};
 const eth={...btc,coin:"ETH",base:"ETH"};
 const binance={coin:"BINANCE:SPOT:BTCUSDT",base:"BTC",quote:"USDT",kind:"spot",venue:"Binance",binanceMarket:"spot",binanceSymbol:"BTCUSDT"};
 const invalid={...binance,coin:"BINANCE:USDM:BTCUSDT"};
 const workspace=(panes,size=4)=>({size,linked:true,layouts:{2:panes.slice(0,1),4:panes}});
 const plan=(panes,primary=btc,size=4)=>planWorkspaceComparisonSources(workspace(panes,size),primary,"1h",[btc,eth,binance,invalid]);
 const pane=(market,interval="1h")=>({market,interval});
 let out=plan([pane(null),pane("ETH"),pane("ETH")]);
 assert.deepEqual(out.map(p=>p.kind),["PRIMARY","FETCH","SHARED"]);
 assert.deepEqual(out.map(p=>p.leader),[null,1,1]);
 assert.equal(out[2].market,eth);
 out=plan([pane("BTC","5m"),pane(null,"5m"),pane("BTC","1h")]);
 assert.deepEqual(out.map(p=>p.kind),["FETCH","SHARED","PRIMARY"]);
 assert.deepEqual(out.map(p=>p.leader),[0,0,null]);
 out=plan([pane("ETH","5m"),pane("ETH","1h"),pane("ETH","5m")]);
 assert.deepEqual(out.map(p=>p.kind),["FETCH","FETCH","SHARED"]);
 assert.equal(out[2].leader,0);
 assert.deepEqual(plan([pane("BTC"),pane(binance.coin),pane(binance.coin)]).map(p=>p.kind),["PRIMARY","FETCH","SHARED"]);
 assert.deepEqual(plan([pane("UNKNOWN"),pane(invalid.coin),pane(null)],null).map(p=>p.kind),["UNAVAILABLE","UNAVAILABLE","UNAVAILABLE"]);
 assert.deepEqual(plan([pane("ETH"),pane("BTC")],btc,2).map(p=>p.kind),["FETCH"]);
 assert.deepEqual(plan([pane("ETH")],btc,1),[]);
 assert.deepEqual(plan([pane("ETH"),pane("ETH"),pane("ETH")],null).map(p=>p.leader),[0,0,0]);
});


test("Decision Memory checks recorded price move against original close and observation time",async()=>{
 const {validDecisionMarketMoves}=await import("../src/domain/veto-charts-v176-memory-replay.ts");
 const t=Date.UTC(2026,10,20,0),step=14_400_000,now=t+25*step;
 const decision={anchor_id:"a",reference_closed_at_ms:t,issuer_at_ms:t+1000,recorded_at:new Date(t+2000).toISOString(),reference_close:100};
 const mark={anchor_id:"a",subsequent_closed_bars:1,source_closed_at_ms:t+step,observed_at:new Date(t+step+1000).toISOString(),source_close:105,price_move_pct:5};
 const valid=(d=[decision],m=[mark],at=now)=>validDecisionMarketMoves(d,m,at);
 assert.equal(valid(),true);
 assert.equal(valid([decision],[]),true);
 assert.equal(valid([],[]),true);
 assert.equal(valid([decision],[{...mark,source_close:95,price_move_pct:-5}]),true);
 assert.equal(valid([decision],[{...mark,source_close:100,price_move_pct:0}]),true);
 assert.equal(valid([decision],[{...mark,source_close:100.123456789,price_move_pct:0.123457}]),true);
 assert.equal(valid([decision],[{...mark,price_move_pct:5.001}]),false);
 assert.equal(valid([decision],[{...mark,source_close:0}]),false);
 assert.equal(valid([decision],[{...mark,price_move_pct:NaN}]),false);
 assert.equal(valid([decision],[{...mark,anchor_id:"b"}]),false);
 assert.equal(valid([decision],[mark,mark]),false);
 assert.equal(valid([{...decision,reference_close:0}]),false);
 assert.equal(valid([{...decision,reference_close:101}]),false);
 assert.equal(valid([decision],[{...mark,observed_at:new Date(now+1).toISOString()}]),false);
 assert.equal(valid([decision],[],t+1500),false);
 assert.equal(valid([decision],[mark],NaN),false);
 assert.equal(valid([decision],[{...mark,source_closed_at_ms:t+step-1}]),false);
 assert.equal(valid([decision],[{...mark,observed_at:new Date(t+step-1).toISOString()}]),false);
});


test("liquidity change coverage separates missing price matches from quiet measured depth",async()=>{
 const {liquidityChangeCoverage,deriveLiquidityAnomalies}=await import("../src/domain/veto-charts-v71-liquidity.ts");
 const now=1800000000000;
 const level=(price,size=100)=>({price,size,quoteNotional:price*size});
 const book=(offset,bid=999,ask=1001)=>({symbol:"BTC",observedAt:now+offset,bids:[level(bid)],asks:[level(ask)]});
 const input={symbol:"BTC",quote:"USD",now,connected:true,bookCurrent:true,books:[book(-3000),book(-2000),book(-1000)]};
 const calc=patch=>liquidityChangeCoverage({...input,...patch});
 assert.deepEqual(calc({}),{state:"OBSERVED",bid:true,ask:true,spread:true,tradeAuthorized:false});
 assert.deepEqual(calc({books:[book(-3000),book(-2000,998),book(-1000)]}),{state:"PARTIAL",bid:false,ask:true,spread:true,tradeAuthorized:false});
 assert.deepEqual(calc({books:[book(-3000),book(-2000,998,1002),book(-1000)]}),{state:"PARTIAL",bid:false,ask:false,spread:true,tradeAuthorized:false});
 assert.equal(calc({bookCurrent:false}).state,"WITHHELD");
 assert.equal(calc({quote:"BTC"}).state,"WITHHELD");
 assert.equal(calc({books:input.books.slice(1)}).state,"WITHHELD");
 assert.equal(calc({books:[book(-1900),book(-1500),book(-1000)]}).state,"WITHHELD");
 assert.equal(calc({books:[book(-3000),{...book(-2000),symbol:"ETH"},book(-1000)]}).state,"WITHHELD");
 assert.deepEqual(deriveLiquidityAnomalies({...input,books:[book(-3000,999.9,1000.1),book(-2000,999.8,1000.2),book(-1000)]}).map(e=>e.kind),["SPREAD_WIDENING"]);
 assert.deepEqual(deriveLiquidityAnomalies(input),[]);
});


test("1,000 observed-bar profile retains the bounded analysis and causal replay prefix",()=>{
 const history=Array.from({length:1001},(_,index)=>{
   const openTime=asOf-(1000-index)*hour;
   return {...rows[index%240],openTime,closeTime:openTime+hour-1};
 });
 const full=buildEngineComparison(history,asOf,comparisonMediumHistoryLimit);
 assert.equal(full.plot.rows.length,1000);
 assert.equal(full.result.rows.length,240);
 const cutoff=asOf-12*hour;
 const replay=buildEngineComparison(history,cutoff,comparisonMediumHistoryLimit);
 assert.equal(replay.plot.rows.length,988);
 assert.equal(replay.plot.rows.at(-1).closeTime,cutoff-1);
 assert.ok(replay.objects.every(object=>object.confirmedAt<cutoff));
});

test("viewport geometry handles 1k, 3k and 10k+ timestamp fixtures without slicing during gestures",async()=>{
 const {chartWindow,chartWindowBounds,panChartViewport,zoomChartViewportAt}=await import("../src/domain/chart-viewport.ts");
 for(const length of [1000,3000,10001]){
   // Timestamp-only synthetic geometry fixture, not exchange market evidence.
   const history=Array.from({length},(_,index)=>({closeTime:(index+1)*hour-1}));
   for(const endTime of [null,history[0].closeTime,history[Math.floor(length/2)].closeTime,history.at(-1).closeTime,0]){
     const view={count:120,endTime};
     const expected=chartWindow(history,view);
     assert.deepEqual(chartWindowBounds(history,view),{start:expected.start,end:expected.end});
     const pan=panChartViewport(history,view,-35);
     const zoom=zoomChartViewportAt(history,view,.75,.4,.6);
     const noSlice=new Proxy(history,{get(target,key,receiver){if(key==="slice")throw new Error("Gesture must not allocate a candle slice");return Reflect.get(target,key,receiver);}});
     assert.deepEqual(panChartViewport(noSlice,view,-35),pan);
     assert.deepEqual(zoomChartViewportAt(noSlice,view,.75,.4,.6),zoom);
     if(endTime!==null)assert.ok(expected.rows.every(row=>row.closeTime<=endTime));
   }
 }
});


test("AutoCharts projection binds anchor prices, receipt clocks and historical evidence",async()=>{
 const {projectRendererEvidence,projectRendererLayers}=await import("../src/domain/chart-renderer-evidence.ts");
 const {result}=buildEngineComparison(rows,asOf);
 const source=result.rows;
 const a=source[10],b=source[13],later=source[20];
 const context={symbol:"BTC",interval:"1h",source:"Hyperliquid/candleSnapshot",asOf};
 const object={id:"synthetic-zone",kind:"support_zone",...context,confirmedAt:b.closeTime,
  price:a.low,endPrice:a.low,endTime:result.lastCloseTime,band:null,state:"ACTIVE",
  anchors:[{time:a.closeTime,confirmedAt:b.closeTime,price:a.low,index:10}],candleRefs:[a.closeTime,b.closeTime]};
 const project=o=>projectRendererEvidence(source,[o],context,true);
 assert.equal(project(object).projected.length,1);
 for(const corrupt of [
  {...object,asOf:asOf+1},
  {...object,anchors:[{...object.anchors[0],price:a.low/2}]},
  {...object,anchors:[{...object.anchors[0],confirmedAt:source[9].closeTime}],candleRefs:[a.closeTime,source[9].closeTime]},
  {...object,candleRefs:[a.closeTime]},
  {...object,candleRefs:[b.closeTime]},
 ])assert.deepEqual(project(corrupt).withheldIds,[object.id]);
 const layers=(o,cutoff)=>projectRendererLayers(result,[o],context,cutoff);
 assert.equal(layers(object,b.closeTime).layers.length,1);
 assert.deepEqual(layers({...object,candleRefs:[...object.candleRefs,later.closeTime]},b.closeTime).withheldIds,[object.id]);
 const broken={...object,kind:"trendline",state:"BROKEN",endTime:later.closeTime,endPrice:later.close};
 assert.deepEqual(layers(broken,b.closeTime).withheldIds,[object.id]);
 assert.equal(layers(broken,later.closeTime).layers.length,1);
});
