import test from "node:test";
import assert from "node:assert/strict";
import {workspacePaneViewport,updateWorkspacePaneViewport} from "../src/domain/chart-workspace.ts";
import {panChartViewport,zoomChartViewportAt} from "../src/domain/chart-viewport.ts";

const span=3600000,shared=100*span-1;
const pane=Object.freeze({market:"ETH",interval:"1h",viewCount:40,futureBars:12});
const rows=Object.freeze(Array.from({length:100},(_,i)=>Object.freeze({closeTime:(i+1)*span-1,open:100,high:110,low:90,close:105,volume:10})));

test("ordinary zoom to the last loaded candle retains independent linked preferences",()=>{
 for(const local of [pane,{...pane,end:shared},{...pane,end:shared+span}]){
  const next=zoomChartViewportAt(rows,workspacePaneViewport(local,shared),.5,.95);
  assert.equal(next.endTime,null);
  const updated=updateWorkspacePaneViewport(local,next,shared);
  assert.equal(updated.viewCount,20);
  assert.equal(updated.end,local.end);
  assert.equal(updated.futureBars,12);
  assert.equal(workspacePaneViewport(updated,shared).endTime,shared);
 }
});
test("pan from an older independent pin to shared edge clears only the older pin",()=>{
 const local={...pane,end:shared-5*span};
 const next=panChartViewport(rows,workspacePaneViewport(local,shared),5);
 assert.equal(next.endTime,null);
 const updated=updateWorkspacePaneViewport(local,next,shared);
 assert.equal(updated.end,undefined);
 assert.equal(updated.futureBars,12);
 assert.equal(workspacePaneViewport(updated,shared).endTime,shared);
});
test("explicit return to latest clears the independent pin and applies requested padding",()=>{
 const local={...pane,end:shared+span};
 const updated=updateWorkspacePaneViewport(local,{count:28,endTime:null,futureBars:2},shared,"latest");
 assert.equal(updated.end,undefined);
 assert.equal(updated.viewCount,28);
 assert.equal(updated.futureBars,2);
 assert.deepEqual(workspacePaneViewport(updated,null),{count:28,endTime:null,futureBars:2});
});
test("independent gestures and linked earlier candle selection retain existing behavior",()=>{
 const local={...pane,end:shared};
 const independent=updateWorkspacePaneViewport(local,{count:30,endTime:null,futureBars:4});
 assert.equal(independent.end,undefined);
 assert.equal(independent.futureBars,4);
 const earlier=updateWorkspacePaneViewport(pane,{count:30,endTime:shared-span},shared);
 assert.equal(earlier.end,shared-span);
 assert.equal(earlier.futureBars,0);
 const zoom=updateWorkspacePaneViewport(local,{...workspacePaneViewport(local,shared),count:25},shared);
 assert.equal(zoom.end,shared);
 assert.equal(zoom.futureBars,12);
});
