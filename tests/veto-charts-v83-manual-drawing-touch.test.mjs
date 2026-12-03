import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {
  v83IsObservedCandlePointer,v83ObservedDrawingPoint,
} from "../src/domain/veto-charts-v83-touch-target.ts";
import {moveManualDrawingAnchor,currentDrawingDraft} from "../src/domain/chart-drawings.ts";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const bounds={
  left:40,right:400,top:30,bottom:250,lastObservedX:330,barWidth:8,
};

test("V83 never snaps a tap on empty future slots into a real candle",()=>{
  assert.equal(v83IsObservedCandlePointer({x:334,y:100},bounds),true);
  assert.equal(v83IsObservedCandlePointer({x:334.01,y:100},bounds),false);
  assert.equal(v83IsObservedCandlePointer({x:355,y:100},bounds),false);
  assert.equal(v83IsObservedCandlePointer({x:399,y:100},bounds),false);
  assert.equal(v83ObservedDrawingPoint({x:355,y:100},bounds,1000,3000),null);
  assert.deepEqual(v83ObservedDrawingPoint({x:330,y:100},bounds,1000,3000),
    {time:1000,price:3000});
});

test("V83 keeps last valid observed points and rejects corrupt pointer geometry",()=>{
  assert.equal(v83ObservedDrawingPoint({x:100,y:100},bounds,undefined,2),null);
  assert.equal(v83ObservedDrawingPoint({x:100,y:100},bounds,1000,NaN),null);
  assert.equal(v83ObservedDrawingPoint({x:100,y:100},bounds,1000,0),null);
  assert.equal(v83ObservedDrawingPoint({x:100,y:100},bounds,1000,-1),null);
  assert.equal(v83ObservedDrawingPoint({x:100,y:100},bounds,2.5,2),null);
  assert.equal(v83IsObservedCandlePointer({x:NaN,y:100},bounds),false);
  assert.equal(v83IsObservedCandlePointer({x:Infinity,y:100},bounds),false);
  assert.equal(v83IsObservedCandlePointer({x:100,y:-5},bounds),false);
  assert.equal(v83IsObservedCandlePointer({x:100,y:251},bounds),false);
  assert.equal(v83IsObservedCandlePointer(null,bounds),false);
  assert.equal(v83IsObservedCandlePointer({x:100,y:150},{...bounds,barWidth:0}),false);
  assert.equal(v83IsObservedCandlePointer({x:100,y:150},{...bounds,right:40}),false);
  assert.equal(v83IsObservedCandlePointer({x:100,y:150},{...bounds,lastObservedX:499}),false);
});

test("V83 anchor release uses only verified observed candle timestamps",()=>{
  const drawing={
    id:"drawing-1",origin:"USER",symbol:"BTC",interval:"1h",
    kind:"trendline",points:[{time:1000,price:120},{time:2000,price:180}],
  };
  const observed=new Set([1000,2000,3000]);
  const valid=v83ObservedDrawingPoint({x:200,y:90},bounds,3000,195);
  assert.ok(valid);
  const changed=moveManualDrawingAnchor(drawing,1,valid,observed);
  assert.deepEqual(changed?.points,[{time:1000,price:120},{time:3000,price:195}]);
  assert.deepEqual(drawing.points,[{time:1000,price:120},{time:2000,price:180}]);
  const future=v83ObservedDrawingPoint({x:370,y:90},bounds,3000,195);
  assert.equal(future,null);
  const stale=v83ObservedDrawingPoint({x:200,y:90},bounds,4000,195);
  assert.ok(stale);
  assert.equal(moveManualDrawingAnchor(drawing,1,stale,observed),null);
  assert.equal(moveManualDrawingAnchor(drawing,1,{time:1000,price:195},observed),null);
});

test("V83 updates final anchor coordinate before one-commit Undo, but rejects future-slot taps",()=>{
  const canvas=read("src/components/charts/veto-charts-canvas.tsx");
  assert.match(canvas,/v83IsObservedCandlePointer\(p,observedPlotBounds!\)/);
  assert.match(canvas,/const point\s*=\s*v83ObservedDrawingPoint\(p,\s*observedPlotBounds!/);
  assert.match(canvas,/if\(commit&&moved&&g&&observedPlotBounds&&canEditDrawings&&!replaying\)/);
  assert.match(canvas,/result\.rows\[g\.index\(bounded\.x\)\]\?\.closeTime/);
  assert.match(canvas,/moveManualDrawingAnchor\(original,active\.anchorIndex,next,loadedCloseTimes\)/);
  assert.match(canvas,/onMoveDrawingAnchor\(active\.drawingId, active\.anchorIndex, active\.current\)/);
  assert.match(canvas,/onCreateDrawing\(drawingTool, \[point\]\)/);
  assert.match(canvas,/onCreateDrawing\(drawingTool, \[draft, point\]\)/);
  assert.doesNotMatch(canvas,/fabricatedCandle|syntheticPrice|fakeOHLCV/);
});


test("draft belongs only to the active two-anchor tool and editable observed slice",()=>{
 const point={time:1000,price:123},record={tool:"trendline",point},observed=new Set([1000]);
 assert.equal(currentDrawingDraft(record,"trendline",true,true,false,observed),point);
 for(const args of [[record,"cursor",true,true,false,observed],[record,"rectangle",true,true,false,observed],[record,"trendline",false,true,false,observed],[record,"trendline",true,false,false,observed],[record,"trendline",true,true,true,observed],[record,"trendline",true,true,false,new Set()],[{tool:"horizontal",point},"horizontal",true,true,false,observed],[{...record,point:{...point,price:NaN}},"trendline",true,true,false,observed],[null,"trendline",true,true,false,observed]])assert.equal(currentDrawingDraft(...args),null);
 assert.deepEqual(record,{tool:"trendline",point:{time:1000,price:123}});
});
test("drawing lifecycle retires stale gesture before release and does not paint invalid drafts",()=>{
 const canvas=read("src/components/charts/veto-charts-canvas.tsx");
 assert.ok(canvas.includes("if(touches.current.size||gesture.current||activeAnchor.current)abortPointerGesture();"));
 assert.ok(canvas.includes("[drawingTool, replaying, canEditDrawings, canAddDrawing, abortPointerGesture, resetHover]"));
 assert.ok(canvas.includes("if(activeAnchor.current||gesture.current?.body)abortPointerGesture();"));
 assert.ok(canvas.includes("const draft=currentDrawingDraft(draftRecord,drawingTool,canEditDrawings,canAddDrawing,replaying,loadedCloseTimes);"));
 assert.ok(canvas.includes("if (!bar || !canAddDrawing || !canEditDrawings || replaying) return;"));
 assert.ok(canvas.includes("setDraftRecord({tool:drawingTool,point})"));
});
