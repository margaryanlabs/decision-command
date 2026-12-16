import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createChartLayoutFrameScheduler} from "../src/domain/chart-gesture-frames.ts";
function fixture(){
 let next=0,requests=0,reads=0,value=0;
 const pending=new Map(),cancelled=[];
 const measured=[];
 const scheduler=createChartLayoutFrameScheduler({request:cb=>{requests++;pending.set(++next,cb);return next;},cancel:id=>{cancelled.push(id);},measure:()=>{reads++;measured.push(value);}});
 return {scheduler,pending,cancelled,measured,change:v=>{value=v;scheduler.schedule();},counts:()=>({requests,reads}),run:id=>pending.get(id)?.()};
}
test("Fold resize bursts read only the latest dimensions once per frame",()=>{
 const f=fixture();
 for(let i=0;i<120;i++)f.change(i);
 assert.deepEqual(f.counts(),{requests:1,reads:0});
 f.run(1);
 assert.deepEqual(f.measured,[119]);
 for(let i=120;i<240;i++)f.change(i);
 assert.deepEqual(f.counts(),{requests:2,reads:1});
 f.run(2);
 assert.deepEqual(f.measured,[119,239]);
});
test("disposed layout frames cannot commit after unmount, even if cancellation races",()=>{
 const f=fixture();f.change(10);f.scheduler.dispose();
 assert.deepEqual(f.cancelled,[1]);f.run(1);f.change(20);f.scheduler.dispose();
 assert.deepEqual(f.counts(),{requests:1,reads:0});
 assert.deepEqual(f.measured,[]);assert.deepEqual(f.cancelled,[1]);
});
test("layout scheduler supports independent chart panes and subsequent frames",()=>{
 const a=fixture(),b=fixture();a.change(20);b.change(30);a.scheduler.dispose();
 a.run(1);b.run(1);assert.deepEqual(a.measured,[]);assert.deepEqual(b.measured,[30]);
 b.change(40);b.run(2);assert.deepEqual(b.measured,[30,40]);
});
test("renderer retires active gestures on committed plot geometry changes",()=>{
 const canvas=readFileSync(new URL("../src/components/charts/veto-charts-canvas.tsx",import.meta.url),"utf8");
 assert.equal((canvas.match(/createChartLayoutFrameScheduler\(\{/g)||[]).length,2);
 assert.equal((canvas.match(/frames\.dispose\(\)/g)||[]).length,2);
 const lifecycle=canvas.slice(canvas.indexOf("const priorPlotSize"),canvas.indexOf("// A new closed candle"));
 assert.ok(lifecycle.includes("previous.width===width&&previous.height===height"));
 assert.ok(lifecycle.includes("abortPointerGesture()"));
 assert.ok(lifecycle.includes("else resetHover()"));
 assert.ok(!lifecycle.includes("updatePriceRange")&&!lifecycle.includes("onViewport(")&&!lifecycle.includes("setDraftRecord"));
 const abort=canvas.slice(canvas.indexOf("const abortPointerGesture"),canvas.indexOf("const clip ="));
 assert.ok(abort.includes("gestureFrames.cancel()"));
 assert.ok(abort.includes("planDrag.current=null"));
 assert.ok(abort.includes("clearLongPress()"));
 assert.ok(abort.includes('document.visibilityState!=="visible"'));
});

test("Fullscreen ownership does not close in-app focus on unrelated events or reopen cancelled focus",()=>{
 const source=readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx",import.meta.url),"utf8");
 const start=source.indexOf("const fullscreen = () => {"),end=source.indexOf('document.addEventListener("keydown", escape)',start);
 assert.ok(start>=0&&end>start);
 const root={},other={};
 const workspaceRef={current:root},document={fullscreenElement:null};
 const focusIntent={current:true},ownedFullscreen={current:false};
 let exits=0,changes=0;
 const setFocus=next=>{focusIntent.current=next;changes++;};
 const exitOwnedFullscreen=()=>{exits++;};
 const event=new Function("workspaceRef","document","focusIntent","ownedFullscreen","setFocus","exitOwnedFullscreen",source.slice(start,end)+";return fullscreen")(workspaceRef,document,focusIntent,ownedFullscreen,setFocus,exitOwnedFullscreen);
 document.fullscreenElement=other;event();
 assert.equal(focusIntent.current,true);assert.equal(changes,0);assert.equal(exits,0);
 document.fullscreenElement=null;event();assert.equal(focusIntent.current,true);
 document.fullscreenElement=root;event();assert.equal(ownedFullscreen.current,true);
 document.fullscreenElement=null;event();assert.equal(focusIntent.current,false);assert.equal(changes,1);
 document.fullscreenElement=root;event();assert.equal(exits,1);assert.equal(focusIntent.current,false);
 workspaceRef.current=null;document.fullscreenElement=null;event();assert.equal(ownedFullscreen.current,false);
 assert.ok(source.includes("if(!focus)exitOwnedFullscreen()"));
 assert.ok(source.includes("if(!focusIntent.current)exitOwnedFullscreen()"));
 assert.ok(source.includes("if(workspaceRef.current&&document.fullscreenElement===workspaceRef.current)"));
});

test("Expanded charts use measured available height without a fixed desktop ceiling",async()=>{
 const {expandedChartHeight}=await import("../src/domain/chart-price-viewport.ts");
 for(const [viewport,available,expected] of [[900,760,760],[1440,1300,1300],[344,225,225],[344,80,180],[800,null,640],[800,1000,800],[800,NaN,640],[NaN,null,640],[800,-20,180],[800,712.9,712]])assert.equal(expandedChartHeight(viewport,available),expected);
 const canvas=readFileSync(new URL("../src/components/charts/veto-charts-canvas.tsx",import.meta.url),"utf8");
 const primary=readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx",import.meta.url),"utf8");
 const secondary=readFileSync(new URL("../src/components/charts/veto-chart-workspace.tsx",import.meta.url),"utf8");
 assert.ok(canvas.includes("const expandedLayout=recoveryLayout&&(focused||workspaceExpanded)"));
 assert.ok(canvas.includes("expandedChartHeight(focusViewportHeight,expandedPlotHeight)"));
 assert.ok(canvas.includes("if(expandedLayout)setExpandedPlotHeight(available)"));
 const condition=canvas.match(/style=\{([^{}]+)\?\{height\}:undefined\}/);
 assert.ok(condition);
 const sized=new Function("workspacePane","expandedLayout","cellHeight","return "+condition[1]);
 for(const pane of [false,true])for(const expanded of [false,true])for(const measured of [null,475]){
  assert.equal(sized(pane,expanded,measured),pane||expanded||measured!==null);
 }
 assert.ok(canvas.includes('container.closest("[data-terminal]")'));
 assert.ok(canvas.includes('container.clientHeight-occupied'));
 assert.ok(primary.includes("workspaceExpanded={designActive&&!replay&&!focus&&workspace.size>1&&expandedWorkspacePane===0}"));
 assert.ok(secondary.includes("workspaceExpanded={expandedPane===paneIndex}"));
});

test("Professional navigation closes conflicting surfaces without mutating chart state",()=>{
 const source=readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx",import.meta.url),"utf8");
 const start=source.indexOf("const designNavigate="),end=source.indexOf("const designGroupHeader=",start);
 assert.ok(start>=0&&end>start);
 const code=source.slice(start,end).replace('name:"chart"|"intelligence"|"decisions"|"live"|"more"',"name");
 const setters=[...new Set(code.match(/\bset[A-Z]\w+(?=\()/g))];
 const state={};
 const navigate=new Function(...setters,code+";return designNavigate")(...setters.map(name=>value=>{state[name]=value;}));
 for(const section of ["chart","intelligence","decisions","live","more"]){
  for(const name of setters)state[name]="initial";
  navigate(section);
  assert.equal(state.setDesignSection,section);
  assert.equal(state.setDesignDesktop,section==="chart"?null:section);
  assert.equal(state.setFocus,section==="chart"?"initial":false);
  assert.equal(state.setPanelOpen,section==="intelligence");
  for(const name of ["setAssetOpen","setQuickOpen","setTimeframeOpen","setMoreOpen","setAnalysisFullscreen","setToolsExpanded","setLensOpen","setLensExpanded","setChartMoreOpen","setChartModeOpen"])assert.equal(state[name],false);
  assert.equal(state.setTimelineOpen,section==="more"?"initial":false);
  assert.equal(state.setPositionPlanKey,section==="decisions"?"initial":null);
 }
 for(const name of ["setView","setSymbol","setInterval","setReplay","setSelectedScenario","setHistories"])assert.equal(setters.includes(name),false);
 assert.ok(source.includes('if(designRecovery&&!researchActive&&!researchOnlySelected)designNavigate("chart")'));
 assert.ok(source.includes("const section=designDesktop??designSection"));
 assert.ok(!source.includes('[designRecovery,designSection,panelOpen,moreOpen,assetOpen,quickOpen,toolsExpanded,chartMoreOpen,chartModeOpen,timeframeOpen]'));
});

test("Mobile settings index overrides category-specific important display rules",()=>{
 const css=readFileSync(new URL("../src/components/charts/veto-chart-design-recovery.css",import.meta.url),"utf8");
 const selector='[data-vcd-review="true"][data-theme] [data-vcd-tools="true"][data-vcd-settings-category][data-vcd-settings-detail="false"] :is([data-vcd-settings-page],.v10-drawing-toolbar){display:none!important}';
 const mobile=css.indexOf(selector);
 assert.ok(mobile>=0,"mobile index must hide every detail page with sufficient specificity");
 assert.ok(css.lastIndexOf("@media(max-width:900px){",mobile)>css.indexOf('[data-vcd-settings-category="appearance"] .vcd-settings-page[data-vcd-settings-page="appearance"]'));
 assert.ok(css.includes('[data-vcd-settings-detail="true"] .vcd-settings-tabs{display:none}'));
});

test("Ordinary zoom preserves proportional future margin without changing observed candle identities",async()=>{
 const {chartFutureBars,chartWindow,panChartViewport,zoomChartViewport,zoomChartViewportAt}=await import("../src/domain/chart-viewport.ts");
 const rows=Array.from({length:240},(_,i)=>({closeTime:(i+1)*3600000}));
 const start={count:80,endTime:null,futureBars:16};
 const near=zoomChartViewport(rows,start,.5);
 assert.equal(near.count,40);
 assert.equal(chartFutureBars(near,rows),8);
 assert.equal(chartWindow(rows,near).rows.at(-1),rows.at(-1));
 const far=zoomChartViewport(rows,near,2);
 assert.equal(far.count,80);assert.equal(chartFutureBars(far,rows),16);
 const zero=panChartViewport(rows,start,-16);
 assert.equal(chartFutureBars(zero,rows),0);
 assert.equal(chartFutureBars(zoomChartViewport(rows,zero,.5),rows),0);
 const historical={count:80,endTime:rows[150].closeTime,futureBars:16};
 const history=zoomChartViewport(rows,historical,.5);
 assert.equal(chartFutureBars(history,rows),0);
 assert.equal(history.endTime,historical.endTime);
 const anchored=zoomChartViewportAt(rows,start,.5,.5,.5);
 assert.equal(anchored.count,40);
 assert.ok(chartWindow(rows,anchored).rows.length>0);
});
test("Hydration and scenario selection preserve canonical zero future margin",()=>{
 const source=readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx",import.meta.url),"utf8");
 assert.ok(source.includes(": 0, // Missing futureBars is the canonical zero-margin viewport."));
 assert.ok(source.includes("futureBars: view.viewport.futureBars ?? 0,"));
 assert.ok(source.includes("[key, defaultCount, designRecovery]"));
 assert.ok(source.includes("[key,defaultCount,designRecovery]"));
});

test("Global sections and inactive panes close candle details without discarding the selected candle",()=>{
 const source=readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx",import.meta.url),"utf8");
 const canvas=readFileSync(new URL("../src/components/charts/veto-charts-canvas.tsx",import.meta.url),"utf8");
 const secondary=readFileSync(new URL("../src/components/charts/veto-chart-workspace.tsx",import.meta.url),"utf8");
 const line=source.split("\n").filter(line=>/const (covered|candleInspectionBlocked)=/.test(line)).join("\n");
 const names=["designActive","designSection","designDesktop","assetOpen","quickOpen","moreOpen","toolsExpanded","panelOpen","chartMoreOpen","chartModeOpen","timeframeOpen","lensOpen"];
 const decide=new Function(...names,"focus","splitDock","analysisFullscreen",line+";return candleInspectionBlocked");
 const defaults=[true,"chart",null,...Array(9).fill(false)];
 assert.equal(decide(...defaults),false);
 for(let i=1;i<names.length;i++){
  const next=[...defaults];next[i]=i===1?"live":i===2?"more":true;
  assert.equal(decide(...next),true,names[i]);
  next[0]=false;assert.equal(decide(...next),false,names[i]);
 }
 for(const section of ["intel","decisions","live"]){
  const context=[...defaults];context[1]=section;context[2]=section;context[7]=true;
  assert.equal(decide(...context,false,true,false),false,"A split dock leaves the chart interactive");
  assert.equal(decide(...context,true,false,false),false,"Focus hides the dock");
  assert.equal(decide(...context,false,true,true),true,"Full research covers the chart");
  context[3]=true;
  assert.equal(decide(...context,false,true,false),true,"Asset search is modal");
 }
 assert.ok(canvas.includes("if(inspectionBlocked)setCandleDetailsOpen(false)"));
 assert.ok(canvas.includes("candleDetailsOpen && !inspectionBlocked &&"));
 assert.ok(canvas.includes('event.stopPropagation();closeCandleInspector();'));
 assert.ok(!canvas.includes('!recoveryLayout&&<div className="v20-candle-time">'));
 assert.ok(source.includes("inspectionBlocked:candleInspectionBlocked"));
 assert.ok(secondary.includes("inspectionBlocked={inspectionBlocked||activePane!==paneIndex}"));
});
test("Compact phone drawing controls reserve only header space, expanded rail stays in flow",()=>{
 const css=readFileSync(new URL("../src/components/charts/veto-chart-design-recovery.css",import.meta.url),"utf8");
 const recovery=css.slice(css.indexOf("/* Owner recovery: compact rail shares"));
 assert.ok(recovery.includes("position:static;inset:auto;display:flex;flex-direction:row"));
 assert.ok(recovery.includes("overflow-x:auto;overflow-y:hidden"));
 assert.ok(recovery.includes("min-height:48px;padding-inline-start:48px"));
 assert.ok(recovery.includes('[data-vcd-pane-inactive="false"]'));
 assert.ok(recovery.includes(":not(.is-focused)"));
});

test("Primary fullscreen retains secondary pane identity while hiding interaction surfaces",()=>{
 const primary=readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx",import.meta.url),"utf8");
 const comparison=readFileSync(new URL("../src/components/charts/veto-chart-workspace.tsx",import.meta.url),"utf8");
 const canvas=readFileSync(new URL("../src/components/charts/veto-charts-canvas.tsx",import.meta.url),"utf8");
 const css=readFileSync(new URL("../src/components/charts/veto-chart-design-recovery.css",import.meta.url),"utf8");
 const expression=primary.match(/\{(!replay && \(!focus\|\|designActive\) && workspace\.size > 1) && <ChartWorkspaceComparison workspace=\{workspace\} hidden=\{focus\}/);
 assert.ok(expression);
 const mounted=new Function("replay","focus","designActive","workspace","return "+expression[1]);
 for(const size of [1,2,4])for(const focus of [true,false])for(const replay of [true,false])for(const design of [true,false])
  assert.equal(mounted(replay,focus,design,{size}),!replay&&size>1&&(!focus||design));
 assert.ok(comparison.includes('className="vc-chart-comparison-grid" hidden={hidden}'));
 assert.ok(comparison.includes("inspectionBlocked:inspectionBlocked||hidden"));
 assert.ok(css.includes('.vc-chart-comparison-grid[hidden]{display:none!important}'));
 const effect=canvas.slice(canvas.indexOf("// Hidden or overlaid workspaces"),canvas.indexOf("const clip ="));
 assert.ok(effect.includes("if(!inspectionBlocked)return;"));
 assert.ok(effect.includes("abortPointerGesture()"));
 assert.ok(!effect.includes("updatePriceRange")&&!effect.includes("onViewport("));
});
test("Explicit secondary latest commands release only an inherited linked cutoff",()=>{
 const comparison=readFileSync(new URL("../src/components/charts/veto-chart-workspace.tsx",import.meta.url),"utf8");
 const canvas=readFileSync(new URL("../src/components/charts/veto-charts-canvas.tsx",import.meta.url),"utf8");
 const command=comparison.match(/onReturnToLatest=\{\(\)=>\{(if\(linked&&endTime!==null\)onLinkedLatest\(\);)\}\}/);
 assert.ok(command);
 const run=new Function("linked","endTime","onLinkedLatest",command[1]);
 for(const linked of [true,false])for(const end of [null,3600000,7200000]){
  let calls=0;run(linked,end,()=>calls++);assert.equal(calls,linked&&end!==null?1:0);
 }
 assert.equal((canvas.match(/onReturnToLatest\?\.\(\);/g)||[]).length,2);
 assert.ok(comparison.includes("onLinkedLatest={onLatest}"));
});

test("Extended intervals inherit the premium plot styling without enabling terminal execution",()=>{
 const css=readFileSync(new URL("../src/components/charts/veto-chart-design-recovery.css",import.meta.url),"utf8");
 const research=readFileSync(new URL("../src/components/charts/veto-extended-timeframe-research.tsx",import.meta.url),"utf8");
 const shared=':is([data-vcd-review="true"],[data-vcd-research-controls="true"])[data-theme]';
 for(const selector of [" .vcd-plot-context{"," .vcd-ohlcv summary {"," .vcd-ohlcv[hidden] {",' .v10-chart[data-vcd-plot="true"]'," .vcd-autoanalysis-actions{"," .v20-candle-inspector{box-sizing:border-box;position:fixed;"])assert.ok(css.includes(shared+selector),selector);
 assert.ok(research.includes('data-vcd-research-identity'));
 assert.ok(research.includes('data-research-trade-authorized="false"'));
 assert.ok(research.includes('inspectionBlocked={professionalShell&&(section!=="chart"||settingsOpen||!!timeframeOpen)}'));
 assert.ok(research.includes('openCandle={null} liveMidPrice={null} interval={interval}'));
 assert.ok(research.includes('settingsTrigger.current?.focus({preventScroll:true})'));
});
