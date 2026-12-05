import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {v84PrecisionPinchTarget,v84NextVisibleDrawingId,canJoinChartGesture,chartTimePanTarget}
  from "../src/domain/veto-charts-v84-gesture-drawings.ts";
import {sameChartViewport} from "../src/domain/chart-viewport.ts";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const rows=Array.from({length:160},(_,i)=>({closeTime:(i+1)*60_000}));
const original={count:40,endTime:null,futureBars:0};

test("V84 ignores corrupted touch distances and out-of-range fractions",()=>{
  assert.equal(v84PrecisionPinchTarget(rows,original,original,0,100,.5,.5),null);
  assert.equal(v84PrecisionPinchTarget(rows,original,original,100,0,.5,.5),null);
  assert.equal(v84PrecisionPinchTarget(rows,original,original,100,7,.5,.5),null);
  assert.equal(v84PrecisionPinchTarget(rows,original,original,NaN,100,.5,.5),null);
  assert.equal(v84PrecisionPinchTarget(rows,original,original,100,Infinity,.5,.5),null);
  assert.equal(v84PrecisionPinchTarget(rows,original,original,100,120,-.1,.5),null);
  assert.equal(v84PrecisionPinchTarget(rows,original,original,100,120,.5,1.1),null);
});

test("V84 uses source gesture baseline and discards duplicate quantized zoom frames",()=>{
  const enlarged=v84PrecisionPinchTarget(rows,original,original,100,130,.5,.5);
  assert.ok(enlarged);
  assert.ok(enlarged.count<original.count);
  assert.equal(v84PrecisionPinchTarget(rows,original,enlarged,100,130,.5,.5),null);
  assert.equal(sameChartViewport(enlarged,{...enlarged}),true);
  const diminished=v84PrecisionPinchTarget(rows,original,original,100,80,.5,.5);
  assert.ok(diminished);
  assert.ok(diminished.count>original.count);
});

test("V84 supports tiny but real midpoint movements instead of 1% dead zone",()=>{
  // With a sufficiently wide history, a <1% fractional midpoint move can
  // shift an integer candle. Such a change must NOT be ignored as sensor noise.
  const history=Array.from({length:800},(_,i)=>({closeTime:(i+1)*60_000}));
  const view={count:200,endTime:history[600].closeTime,futureBars:0};
  const next=v84PrecisionPinchTarget(history,view,view,100,100,.4,.4075);
  assert.ok(next, "crosshair midpoint moved enough to change observed candle");
});

test("V84 cycles only visible drawings, including wrap-around and missing selection",()=>{
  const ids=["old-trend","level-a","level-b","old-trend-2"];
  const visible=new Set(["level-a","level-b"]);
  assert.equal(v84NextVisibleDrawingId(ids,visible,"level-a",1),"level-b");
  assert.equal(v84NextVisibleDrawingId(ids,visible,"level-b",1),"level-a");
  assert.equal(v84NextVisibleDrawingId(ids,visible,"level-a",-1),"level-b");
  assert.equal(v84NextVisibleDrawingId(ids,visible,"old-trend",1),"level-a");
  assert.equal(v84NextVisibleDrawingId(ids,visible,null,-1),"level-b");
  assert.equal(v84NextVisibleDrawingId(ids,new Set(),null,1),null);
  assert.deepEqual(ids,["old-trend","level-a","level-b","old-trend-2"]);
});

test("V84 chart and editor use shared safe gesture and drawing contracts",()=>{
  const canvas=read("src/components/charts/veto-charts-canvas.tsx");
  const app=read("src/components/charts/veto-charts-experience.tsx");
  assert.match(canvas,/v84PrecisionPinchTarget\(/);
  assert.match(canvas,/gestureFrames\.latest\(viewport\)/);
  assert.doesNotMatch(canvas,/Math\.abs\(factor - 1\) > 0\.01/);
  assert.match(app,/data-v84-drawing-next="true"/);
  assert.match(app,/data-v84-drawing-prev="true"/);
  assert.match(app,/v84NextVisibleDrawingId\(/);
  assert.match(app,/displayableDrawingIds/);
  assert.match(app,/drawingPriceText=\(price:number\)=>formatDrawingEditorPrice\(price,selectedVerifiedMarket\)/);
  assert.equal((app.match(/setEditPrices\(next\.points\.map\(p=>drawingPriceText\(p\.price\)\)\)/g)??[]).length,2);
});


test("a replacement contact cannot restart a partly released pinch",()=>{
 for(const [tracked,multi,duplicate,expected] of [[0,false,false,true],[1,false,false,true],[2,true,false,false],[1,true,false,false],[1,false,true,false],[0,true,false,true],[-1,false,false,false],[NaN,false,false,false]])assert.equal(canJoinChartGesture(tracked,multi,duplicate),expected);
});
test("time pan returns exactly to the original viewport after crossing the dead zone",()=>{
 const origin={count:40,endTime:rows[100].closeTime,futureBars:0};
 assert.equal(chartTimePanTarget(rows,origin,2,400,false),null);
 const moved=chartTimePanTarget(rows,origin,80,400,false);
 assert.ok(moved&&moved.endTime<origin.endTime);
 for(const dx of [0,1,-1,2.99,-2.99])assert.equal(chartTimePanTarget(rows,origin,dx,400,true),origin);
 const latest={count:40,endTime:null,futureBars:12};
 assert.equal(chartTimePanTarget(rows,latest,0,400,true),latest);
 assert.equal(chartTimePanTarget(rows,origin,NaN,400,true),null);
 assert.equal(chartTimePanTarget(rows,origin,80,0,true),null);
});
test("gesture wiring prevents partial pinch restart and stale pointer streams",()=>{
 const canvas=read("src/components/charts/veto-charts-canvas.tsx");
 assert.ok(canvas.includes("canJoinChartGesture(touches.current.size,gesture.current?.multiTouch??false,touches.current.has(event.pointerId))"));
 assert.ok(canvas.includes("chartTimePanTarget(result.rows,drag.view,dx,drag.plotCssWidth,!!drag.timePanned)"));
 assert.ok(canvas.includes("drag.pricePanned||shouldPanPrice"));
 assert.ok(canvas.includes("if(target){drag.pricePanned=true;updatePriceRange(target);}"));
 assert.ok(canvas.includes("!event.currentTarget.hasPointerCapture(event.pointerId))abortPointerGesture()"));
 assert.ok(canvas.includes("!Number.isFinite(event.deltaY) || event.deltaY===0"));
});
