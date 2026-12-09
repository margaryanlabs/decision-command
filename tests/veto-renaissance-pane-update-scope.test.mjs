import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";

// Execute the actual pane updater with a deferred functional state setter.
// Not a React renderer or browser gesture scheduling test.
const source=readFileSync(new URL("../src/components/charts/veto-chart-workspace.tsx",import.meta.url),"utf8");
const start=source.indexOf("  const updatePane=(index:number,next:WorkspacePane)"),end=source.indexOf("  const commonInterval=",start);
assert.ok(start>=0&&end>start);
const handler=stripTypeScriptTypes(source.slice(start,end));
const pane={market:"ETH",interval:"1h",viewCount:42};
const sibling={market:"SOL",interval:"15m"};
const initial={size:4,linked:true,layouts:{2:[{market:null,interval:"1h"}],4:[pane,sibling,{market:null,interval:"1d"}]}};
function fixture(){
 const pending=[];
 const update=runInNewContext(handler+"\nupdatePane;",{size:4,panes:initial.layouts[4],onChange:fn=>pending.push(fn)});
 return {update,apply:state=>pending.shift()(state)};
}
const change=(patch)=>({...initial,layouts:{...initial.layouts,4:[{...pane,...patch},...initial.layouts[4].slice(1)]}});
test("late gesture cannot restore the previous market or timeframe",()=>{
 for(const patch of [{market:"BTC"},{interval:"4h"},{market:null}]){
  const f=fixture();f.update(0,{...pane,viewCount:60});const newer=change(patch);
  assert.equal(f.apply(newer),newer);
 }
});
test("selection from an unchanged pane is accepted without changing sibling or inactive layout",()=>{
 const f=fixture();f.update(0,{...pane,market:"BTC",interval:"4h"});const next=f.apply(initial);
 assert.equal(next.layouts[4][0].market,"BTC");assert.equal(next.layouts[4][0].interval,"4h");
 assert.equal(next.layouts[4][1],sibling);assert.equal(next.layouts[2],initial.layouts[2]);
 assert.equal(initial.layouts[4][0],pane);
});
test("same-scope gesture updates remain eligible after a previous gesture",()=>{
 const f=fixture();f.update(0,{...pane,viewCount:60});f.update(0,{...pane,viewCount:90});
 const first=f.apply(initial);assert.equal(first.layouts[4][0].viewCount,60);
 assert.equal(f.apply(first).layouts[4][0].viewCount,90);
});
test("changed layout and missing pane slot are rejected",()=>{
 const f=fixture();f.update(0,{...pane,viewCount:60});const two={...initial,size:2};assert.equal(f.apply(two),two);
 const g=fixture();g.update(9,pane);assert.equal(g.apply(initial),initial);
});
