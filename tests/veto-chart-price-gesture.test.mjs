import test from "node:test";
import assert from "node:assert/strict";
import {closedPlotExtents,resolveLivePlotFrame,validPlotCandle,automaticPriceViewport,validPriceViewport,resolvePriceViewport,priceAxisDragViewport,priceGestureTarget,panPriceViewport,pinchPriceViewport,zoomPriceViewport} from "../src/domain/chart-price-viewport.ts";

const origin={low:100,high:200};
test("price axis horizontal drift never detaches AutoScale",()=>{
 for(const dy of [0,1,-1,2.99,-2.99,NaN,Infinity])assert.equal(priceAxisDragViewport(origin,dy,false),null);
});
test("deliberate price axis motion changes range, manual return restores baseline",()=>{
 const expanded=priceAxisDragViewport(origin,32,false),contracted=priceAxisDragViewport(origin,-32,false);
 assert.ok(expanded.low<origin.low&&expanded.high>origin.high);
 assert.ok(contracted.low>origin.low&&contracted.high<origin.high);
 assert.deepEqual(priceAxisDragViewport(origin,0,true),origin);
});
test("value-equal ranges do not detach automatic price scale",()=>{
 assert.equal(priceGestureTarget(origin,{...origin},false),null);
 assert.equal(priceGestureTarget(origin,zoomPriceViewport(origin,1),false),null);
 assert.equal(priceGestureTarget(origin,panPriceViewport(origin,0,300),false),null);
 assert.equal(priceGestureTarget(origin,pinchPriceViewport(origin,30,30,.5,.5),false),null);
 assert.deepEqual(priceGestureTarget(origin,{...origin},true),origin);
});
test("invalid price samples are withheld even during a manual gesture",()=>{
 for(const range of [null,{low:100,high:100},{low:NaN,high:200},{low:100,high:Infinity}]){
  assert.equal(priceGestureTarget(origin,range,false),null);
  assert.equal(priceGestureTarget(origin,range,true),null);
 }
 assert.equal(priceAxisDragViewport(origin,NaN,true),null);
 assert.equal(priceGestureTarget({low:200,high:100},origin,true),null);
});
test("genuine pan and pinch targets retain original calculations",()=>{
 const pan=panPriceViewport(origin,30,300),pinch=pinchPriceViewport(origin,30,60,.5,.5);
 assert.deepEqual(priceGestureTarget(origin,pan,false),{low:110,high:210});
 assert.deepEqual(priceGestureTarget(origin,pinch,false),{low:125,high:175});
 assert.deepEqual(origin,{low:100,high:200});
});


test("AutoScale fits ordinary and flat observed price ranges",()=>{
 const range=automaticPriceViewport(100,200,1);
 assert.deepEqual(range,{low:90,high:210});
 const flat=automaticPriceViewport(100,100,1);
 assert.ok(validPriceViewport(flat)&&flat.low<100&&flat.high>100);
 const tiny=automaticPriceViewport(.00000001,.00000002,1);
 assert.ok(validPriceViewport(tiny)&&tiny.low<.00000001&&tiny.high>.00000002);
 assert.deepEqual(resolvePriceViewport(range,origin),origin);
});
test("AutoScale refuses invalid geometry and avoids midpoint overflow",()=>{
 for(const args of [[NaN,200,1],[100,Infinity,1],[0,200,1],[200,100,1],[100,200,0],[100,200,Infinity],[1,Number.MAX_VALUE,4],[Number.MIN_VALUE,Number.MIN_VALUE,1]])assert.equal(automaticPriceViewport(...args),null);
 const large=automaticPriceViewport(9e307,1e308,1);
 assert.ok(validPriceViewport(large)&&large.low<9e307&&large.high>1e308);
});


test("Closed plot extents retain exact range and volume across immutable source slices",()=>{
 const rows=Object.freeze([Object.freeze({low:90,high:110,open:100,close:105,volume:0}),Object.freeze({low:95,high:120,open:105,close:100,volume:.5})]);
 assert.deepEqual(closedPlotExtents(rows),{lo:90,hi:120,maxVolume:.5});
 assert.deepEqual(closedPlotExtents(rows.map(r=>({...r,volume:0}))),{lo:90,hi:120,maxVolume:0});
 assert.equal(closedPlotExtents(rows.slice(0,1)),null);
 for(const bad of [{low:0},{high:NaN},{open:121},{close:89},{volume:-1},{volume:Infinity}]){
  assert.equal(validPlotCandle({...rows[0],...bad}),false);
  assert.equal(closedPlotExtents([rows[0],{...rows[0],...bad}]),null);
 }
 assert.equal(validPlotCandle(rows[0]),true);
});

test("Live overlay rejection retains the closed candle frame and independent manual bounds",()=>{
 const closed={lo:90,hi:120,maxVolume:20};
 const bar={row:{low:105,high:130,open:115,close:120,volume:50},source:"stream"};
 const fit=resolveLivePlotFrame(closed,null,null,1,null);
 assert.deepEqual(fit.range,automaticPriceViewport(90,120,1));
 assert.equal(fit.liveWithheld,false);
 const live=resolveLivePlotFrame(closed,bar,140,1,null);
 assert.equal(live.forming,bar);assert.equal(live.mid,140);assert.equal(live.maxVolume,50);
 assert.deepEqual(live.range,automaticPriceViewport(90,140,1));
 for(const patch of [{low:0},{high:NaN},{open:131},{volume:-1},{volume:Infinity}]){
  const invalid=resolveLivePlotFrame(closed,{...bar,row:{...bar.row,...patch}},null,1,null);
  assert.equal(invalid.forming,null);assert.equal(invalid.liveWithheld,true);
  assert.deepEqual(invalid.range,fit.range);assert.equal(invalid.maxVolume,20);
 }
 for(const quote of [NaN,Infinity,-1,0,Number.MAX_VALUE]){
  const invalid=resolveLivePlotFrame(closed,null,quote,1,null);
  assert.equal(invalid.mid,null);assert.equal(invalid.liveWithheld,true);assert.deepEqual(invalid.range,fit.range);
 }
 const manual={low:100,high:110};
 const fallback=resolveLivePlotFrame(closed,bar,Number.MAX_VALUE,1,manual);
 assert.deepEqual(fallback.range,manual);assert.equal(fallback.forming,null);assert.equal(fallback.mid,null);
 assert.equal(resolveLivePlotFrame(closed,null,null,NaN,null),null);
 assert.deepEqual(resolveLivePlotFrame(closed,null,null,NaN,manual).range,manual);
});

test("Price ticks survive narrow high-offset and subnormal viewports without duplicate labels",async()=>{
 const {premiumPriceTicks,premiumPriceTickLabels}=await import("../src/domain/chart-premium-axis.ts");
 assert.deepEqual(premiumPriceTicks(100,200,260),[100,120,140,160,180,200]);
 for(const [lo,hi,height] of [[1e16,1e16+2,520],[1e308,1e308+2e292,520],[Number.MIN_VALUE,2*Number.MIN_VALUE,520],[-1e-300,1e-300,260],[100,101,10]]){
  const ticks=premiumPriceTicks(lo,hi,height);
  assert.ok(ticks.length>=2&&ticks.length<=11);
  assert.ok(ticks.every((v,i)=>Number.isFinite(v)&&v>=lo&&v<=hi&&(i===0||v>ticks[i-1])));
  assert.equal(new Set(premiumPriceTickLabels(ticks,()=> "same")).size,ticks.length);
 }
 for(const args of [[0,0,400],[0,Infinity,400],[0,1,0],[-Number.MAX_VALUE,Number.MAX_VALUE,400]])
  assert.deepEqual(premiumPriceTicks(...args),[]);
});
test("Bounded plot height never grows above its container on a translated or clipped frame",async()=>{
 const {availableChartHeight}=await import("../src/domain/chart-price-viewport.ts");
 assert.equal(availableChartHeight(660,56,200,0,48,36,12),412);
 assert.equal(availableChartHeight(660,56,160,40,48,36,12),412);
 assert.equal(availableChartHeight(660,56,-100,0,48,36,12),556);
 assert.equal(availableChartHeight(660,56,900,0,48,36,12),0);
 assert.equal(availableChartHeight(660,-Number.MAX_VALUE,Number.MAX_VALUE,0,0,0,0),null);
});

test("Compact price plots reclaim height without overlapping the volume strip or time axis",async()=>{
 const {chartVerticalGeometry}=await import("../src/domain/chart-price-viewport.ts");
 for(const h of [180,200,220,240,280,320,360,400,480,520,720,1300]){
  const g=chartVerticalGeometry(h,true);
  assert.ok(g&&g.bottom>g.top&&g.bottom<g.volumeRule&&g.volumeRule<g.volumeLabel&&g.volumeLabel<g.volumeTop);
  assert.equal(g.volumeBottom-g.volumeTop,g.volumeHeight);
  assert.equal(g.volumeBottom,h-30);
  assert.ok(g.volumeHeight>=24&&g.volumeHeight<=48);
  assert.ok(g.bottom>h-112);
 }
 const compact=chartVerticalGeometry(180,true);
 assert.equal(compact.bottom-compact.top,86);
 assert.deepEqual(chartVerticalGeometry(500,false),{top:30,bottom:388,volumeTop:430,volumeBottom:470,volumeHeight:40,volumeRule:409,volumeLabel:423});
 for(const h of [NaN,Infinity,-1,0,30])assert.equal(chartVerticalGeometry(h,true),null);
});
test("Both candle renderers and the forming volume bar use the same vertical contract",async()=>{
 const {readFileSync}=await import("node:fs");
 const source=readFileSync(new URL("../src/components/charts/veto-charts-canvas.tsx",import.meta.url),"utf8");
 for(const fragment of ["chartVerticalGeometry(height,recoveryLayout)","...vertical,","v79BatchCandlePaths(g.rows,g,g.bar,g.volumeBottom,g.volumeHeight,g.maxVolume)","y={g.volumeBottom-(c.volume/g.maxVolume)*g.volumeHeight}","height={(c.volume/g.maxVolume)*g.volumeHeight}","y={g.volumeTop} width={g.right-g.left} height={g.volumeHeight}","bar.volume / g.maxVolume * g.volumeHeight","y={g.volumeBottom-volume}","y1={g.volumeRule} y2={g.volumeRule}","y={g.volumeLabel}"])assert.ok(source.includes(fragment),fragment);
});

test("Only the initial price plot or price axis can own vertical scaling",async()=>{
 const {chartPriceGestureOrigin}=await import("../src/domain/chart-price-viewport.ts");
 const bounds={left:8,right:250,top:18,bottom:104};
 for(const point of [{x:8,y:18},{x:249,y:104},{x:100,y:60}])assert.equal(chartPriceGestureOrigin(point,bounds,false),true);
 for(const point of [null,{x:7,y:60},{x:250,y:60},{x:100,y:17},{x:100,y:105},{x:100,y:145},{x:NaN,y:60}])assert.equal(chartPriceGestureOrigin(point,bounds,false),false);
 assert.equal(chartPriceGestureOrigin({x:250,y:60},bounds,true),true);
 assert.equal(chartPriceGestureOrigin({x:280,y:145},bounds,true),false);
 assert.equal(chartPriceGestureOrigin({x:249,y:60},bounds,true),false);
 assert.equal(chartPriceGestureOrigin({x:100,y:60},{...bounds,bottom:18},false),false);
});
test("AutoScale is protected from vertical volume-strip and one-finger drawing gestures",async()=>{
 const {readFileSync}=await import("node:fs");
 const canvas=readFileSync(new URL("../src/components/charts/veto-charts-canvas.tsx",import.meta.url),"utf8");
 for(const fragment of ["priceOrigin:chartPriceGestureOrigin(multiTouch?midpoint:start,g,false)","if(axes.y&&drag.priceOrigin&&g.bottom>g.top)","if(recoveryLayout&&drag.priceOrigin&&drawingTool===\"cursor\"&&(drag.pricePanned||shouldPanPrice","chartPriceGestureOrigin(start,g,true)","chartPriceGestureOrigin(point,g,true)","chartPriceGestureOrigin(p,g,false)"])assert.ok(canvas.includes(fragment),fragment);
});
