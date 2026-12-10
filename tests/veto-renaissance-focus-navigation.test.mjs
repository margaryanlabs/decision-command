import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";

// Exercise both actual component handlers, not a reconstructed state reducer.
// State setters and the fullscreen API are controlled fixtures, not React/DOM.
const source=readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx",import.meta.url),"utf8");
function extract(start,end){
 const a=source.indexOf(start),b=source.indexOf(end,a);
 assert.ok(a>=0&&b>a,start);
 return source.slice(a,b);
}
const code=stripTypeScriptTypes(extract("  const toggleFocus = async","  const [layout,")+extract("  const designNavigate=","  const designGroupHeader="));
const overlays=["AssetOpen","QuickOpen","TimeframeOpen","PanelOpen","MoreOpen","AnalysisFullscreen","ToolsExpanded","LensOpen","LensExpanded","ChartMoreOpen","ChartModeOpen","TimelineOpen","HelixPanelOpen"];
function fixture({mobile=true,designRecovery=true,extendedResearch=null,focused=false,section="more",rejectFullscreen=false}={}){
 const state=Object.fromEntries(overlays.map(key=>[key,true]));
 Object.assign(state,{DesignSection:section,DesignDesktop:section,HelixMarker:"old",PositionPlanKey:"old"});
 const writes=[],focusIntent={current:focused};let requests=0,exits=0;
 const context={designRecovery,extendedResearch,focusIntent,window:{matchMedia:()=>({matches:mobile})},workspaceRef:{current:{requestFullscreen:async()=>{requests++;if(rejectFullscreen)throw Error("denied");}}},exitOwnedFullscreen:()=>{exits++;},setFocus:v=>{writes.push("Focus");focusIntent.current=v;}};
 for(const name of [...overlays,"DesignSection","DesignDesktop","HelixMarker","PositionPlanKey","DesignSize","Space","Tab","InspectorCollapsed"]){context["set"+name]=v=>{writes.push(name);state[name]=v;};}
 const toggle=runInNewContext(code+"\ntoggleFocus;",context);
 return {state,writes,focusIntent,toggle,get requests(){return requests;},get exits(){return exits;}};
}
function assertChart(f){
 assert.equal(f.state.DesignSection,"chart");assert.equal(f.state.DesignDesktop,null);
 for(const key of overlays)assert.equal(f.state[key],false,key);
 assert.equal(f.state.HelixMarker,null);assert.equal(f.state.PositionPlanKey,null);
 assert.equal(f.focusIntent.current,true);
 assert.ok(f.writes.indexOf("DesignSection")<f.writes.indexOf("Focus"));
}
test("mobile focus returns to chart from each auxiliary section without native fullscreen",async()=>{
 for(const section of ["intelligence","decisions","live","more"]){const f=fixture({section});await f.toggle();assertChart(f);assert.equal(f.requests,0);assert.equal(f.exits,0);}
});
test("desktop focus closes auxiliary surfaces even if native fullscreen is denied",async()=>{
 for(const rejectFullscreen of [false,true]){const f=fixture({mobile:false,rejectFullscreen});await f.toggle();assertChart(f);assert.equal(f.requests,1);}
});
test("exiting focus does not reopen or navigate auxiliary sections",async()=>{
 const f=fixture({focused:true});await f.toggle();assert.equal(f.focusIntent.current,false);assert.equal(f.exits,1);assert.deepEqual(f.writes,["Focus"]);
});
test("legacy and extended research focus retain their existing navigation contract",async()=>{
 for(const options of [{designRecovery:false},{extendedResearch:"8h"}]){const f=fixture(options);await f.toggle();assert.equal(f.focusIntent.current,true);assert.equal(f.state.PanelOpen,false);assert.equal(f.state.AnalysisFullscreen,false);assert.equal(f.state.DesignSection,"more");assert.ok(!f.writes.includes("DesignSection"));}
});
