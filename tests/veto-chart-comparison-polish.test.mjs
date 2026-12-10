import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readChartWorkspace, reuseWorkspaceCandles } from "../src/domain/chart-workspace.ts";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const workspace = read("src/components/charts/veto-chart-workspace.tsx");
const shell = read("src/components/charts/veto-charts-experience.tsx");
const command = read("src/components/charts/veto-terminal-v18.tsx");
const cockpit = read("src/components/charts/veto-decision-cockpit.tsx");

test("single chart is the default; two and four are opt-in, and persisted layout stays user-owned", () => {
  assert.equal(readChartWorkspace(null).size, 1);
  assert.equal(readChartWorkspace({ size: 2 }).size, 2);
  assert.equal(readChartWorkspace({ size: 4 }).size, 4);
  assert.match(workspace, /localStorage\.setItem\(CHART_WORKSPACE_KEY/);
  assert.match(workspace, /if \(workspace\.size === 1\) return null/);
  assert.match(workspace, /data-close-comparison/);
  assert.match(workspace, /size: 1/);
  assert.match(shell, /previous\.size > 1 \? 1 : 2/);
});

test("compact comparison controls work independently of buried advanced layout controls", () => {
  assert.match(command, /data-comparison-toggle aria-pressed=\{comparisonEnabled\}/);
  assert.match(command, /onClick=\{onCompareToggle\}/);
  assert.match(command, /Close comparison charts/);
  assert.match(command, /Open comparison chart/);
  assert.match(shell, /comparisonAvailable=\{!replay && !focus\}/);
  assert.match(shell, /data-chart-workspace-layout/);
  assert.match(workspace, /Close comparison charts/);
});

test("comparison values are from real closed candles, source status, and the displayed window", () => {
  assert.match(workspace, /canReadWorkspaceCandle\(bar, interval, requestedAt\)/);
  assert.match(workspace, /const status = isChartCloseCurrent/);
  assert.match(workspace, /data-comparison-price-axis="true"/);
  assert.match(workspace, /formatVetoPrice\(high\)/);
  assert.match(workspace, /formatVetoPrice\(low\)/);
  assert.match(workspace, /firstClose > 0 && lastClose !== null/);
  assert.match(workspace, /lastClose \/ firstClose - 1/);
  assert.match(workspace, /Change between the first and last displayed closed candles/);
  assert.doesNotMatch(workspace, /submitOrder|placeOrder|executeOrder/);
});

test("WAIT and WATCH are explicitly differentiated; conditional status never authorizes orders", () => {
  assert.match(cockpit, /WATCH means an unconfirmed scenario under observation/);
  assert.match(cockpit, /The main VETO WAIT is correct/);
  assert.match(cockpit, /SETUP confirms the chart condition only/);
  assert.match(cockpit, /data-cockpit-authority-note/);
  assert.match(cockpit, /data-trade-authorized="false"/);
  assert.doesNotMatch(cockpit, /submitOrder|placeOrder|executeOrder/);
});


test("comparison candle receipts are scoped and lose current status when the source stalls",()=>{
 assert.match(workspace,/const scope=JSON.stringify\(\[symbol,interval,limit\]\)/);
 assert.match(workspace,/setSnapshot\(\{\.\.\.loading,scope\}\)/);
 assert.match(workspace,/previous\.scope===scope/);
 assert.match(workspace,/setSnapshot\(previous=>\(\{rows:reuseWorkspaceCandles\(previous.rows,rows,previous.scope===scope\),fetchedAt,scope,status\}\)\)/);
 assert.match(workspace,/enabled&&symbol&&snapshot\.scope===scope\?snapshot:loading/);
 assert.match(workspace,/rawStatus==="current"&&\(!isChartSourceFetchRecent\(fetchedAt\?\?0,observedAt\)/);
 assert.match(workspace,/isChartCloseCurrent\(rows\.at\(-1\)\?\.closeTime\?\?null,pane\.interval,observedAt\)/);
 assert.match(workspace,/status==="current" && windowChange !== null/);
 const multivenue=read("src/data/market/veto-multivenue-market-stream.ts");
 assert.match(multivenue,/volumeObservation:emptyVetoLiveMarket\(feed\.quote\)\.volumeObservation/);
});


test("comparison evidence is memoized on source revision rather than cursor movement",()=>{
 assert.match(workspace,/const observedAt=Date\.now\(\)/);
 assert.match(workspace,/workspaceTechnicalSummary\(history,market,pane\.interval,status,historical,fetchedAt\?\?0,fetchedAt\?\?0\)/);
 assert.match(workspace,/const reference=useMemo\(/);
 assert.match(workspace,/\[reference,referenceCurrent,pane\.interval,visible,fetchedAt\]/);
 assert.match(workspace,/asOf:Math\.min\(reference\.fetchedAt,fetchedAt\?\?0\)/);
});
test("comparison plot has keyboard navigation and visible focus without overflow masking",()=>{
 assert.match(workspace,/role="group" tabIndex=\{0\}/);
 assert.match(workspace,/\["ArrowLeft","ArrowRight","Home","End"\]/);
 assert.match(workspace,/event\.key==="Enter"[\s\S]*?jump\(inspected\.closeTime\)/);
 assert.match(workspace,/event\.key==="Escape"[\s\S]*?setCursor\(null\)/);
 assert.match(workspace,/onBlur=\{\(\)=>\{setCursor\(null\)/);
 const css=read("src/components/charts/veto-chart-workspace.css");
 assert.match(css,/\.vc-chart-comparison-pane svg:focus-visible/);
 assert.match(css,/\(pointer:coarse\)/);
 assert.match(css,/min-height:44px/);
 assert.doesNotMatch(css,/overflow-x\s*:\s*hidden/);
});


test("Ask recorded history uses isolated Charts identity and retires private turns on auth changes",()=>{
 const panel=read("src/components/charts/veto-charts-context-panel.tsx");
 assert.doesNotMatch(panel,/import\("@\/lib\/supabase"\)/);
 assert.match(panel,/import\("@\/lib\/veto-charts-identity"\)/);
 assert.match(panel,/client\.auth\.getUser\(\), canceled/);
 assert.match(panel,/session\.data\.session\?\.user\.id !== before\.data\.user\.id/);
 assert.match(panel,/after\.data\.user\?\.id !== before\.data\.user\.id/);
 assert.match(panel,/onAuthStateChange\(\(event\)/);
 assert.match(panel,/pendingController\.abort\(\)/);
 assert.match(panel,/old\.filter\(turn => !turn\.archive\)/);
 assert.match(panel,/answer: pending, archive: true/);
 assert.match(panel,/archiveAuthUnsubscribe\.current\?\.\(\)/);
 const memory=read("src/components/charts/veto-charts-v176-decision-memory.tsx");
 assert.match(memory,/session\.data\.session\.user\.id!==before\.data\.user\.id/);
 assert.match(memory,/generation===request\.current&&!abort\.signal\.aborted/);
});


test("Ask archive admits only validated prospective records and Decision Memory checks displayed arithmetic",()=>{
 const panel=read("src/components/charts/veto-charts-context-panel.tsx");
 assert.match(panel,/\.ok===true/);
 assert.match(panel,/scope==="PROSPECTIVE_RECEIPTS_ONLY"/);
 assert.match(panel,/reviewProspectiveDecisionMemory\(\(raw as \{receipts:unknown\}\)\.receipts\)\.state!=="WITHHELD"/);
 assert.match(panel,/Date\.parse\(r\.recorded_at\)>now/);
 assert.match(panel,/r\.outcomes\.some\(o=>Date\.parse\(o\.recorded_at\)>now\)/);
 assert.match(panel,/h\.direction==="neutral"\?h\.trigger!==null/);
 assert.match(panel,/!Number\.isFinite\(h\.trigger\)\|\|h\.trigger<=0/);
 const memory=read("src/components/charts/veto-charts-v176-decision-memory.tsx");
 assert.match(memory,/validDecisionMarketMoves\(v\.decisions,v\.marks,Date\.now\(\)\)/);
});

// QRE-005: test the real shared price viewport policy and its renderer binding.
test("horizontal chart swipes preserve automatic price scaling", async()=>{
 const {shouldPanPrice,panPriceViewport}=await import("../src/domain/chart-price-viewport.ts");
 for(const [dx,dy] of [[100,12],[100,-12],[20,20],[3,8],[0,9],[100,3]])assert.equal(shouldPanPrice(dx,dy,false),false);
 for(const [dx,dy] of [[8,30],[8,-30],[0,10]])assert.equal(shouldPanPrice(dx,dy,false),true);
 assert.equal(shouldPanPrice(100,12,true),true);
 assert.equal(shouldPanPrice(0,2,true),false);
 assert.equal(shouldPanPrice(NaN,30,false),false);
 assert.equal(shouldPanPrice(0,Infinity,false),false);
 const origin={low:100,high:200};
 assert.equal(panPriceViewport(origin,30,0),origin);
 assert.deepEqual(panPriceViewport(origin,30,300),{low:110,high:210});
 const renderer=read("src/components/charts/veto-charts-canvas.tsx");
 assert.ok(renderer.includes("shouldPanPrice(dx,dy,manualPriceRef.current!==null)"));
 assert.ok(renderer.includes("priceGestureTarget(drag.priceRange,next,manualPriceRef.current!==null)"));
 assert.ok(renderer.includes("priceAxisDragViewport(drag.priceRange,dy,manualPriceRef.current!==null)"));
 assert.ok(!renderer.includes("if(recoveryLayout&&Math.abs(dy)>=3)updatePriceRange"));
});

test("QRE-005: manual range visibility uses observed candle extrema",async()=>{
 const {visibleClosedCandles}=await import("../src/domain/chart-price-viewport.ts");
 const rows=[{low:59500,high:60500},{low:60200,high:61200}];
 assert.equal(visibleClosedCandles(rows,{low:38000,high:43000}),0);
 assert.equal(visibleClosedCandles(rows,{low:59000,high:62000}),2);
 assert.equal(visibleClosedCandles(rows,{low:60500,high:60800}),2);
 assert.equal(visibleClosedCandles(rows,{low:62000,high:59000}),0);
 assert.equal(visibleClosedCandles([{low:1,high:1}],{low:0,high:2}),1);
 const renderer=read("src/components/charts/veto-charts-canvas.tsx");
 assert.ok(renderer.includes("data-veto-price-outside"));
 assert.ok(renderer.includes("data-veto-visible-candles={visibleCandles}"));
 assert.ok(!renderer.includes("updatePriceRange(manualPriceRef.current?null:{low:g.low,high:g.high})"));
});
test("QRE-006: bounded plot allocation is scroll invariant and releases dock space",async()=>{
 const {availableChartHeight}=await import("../src/domain/chart-price-viewport.ts");
 const base=availableChartHeight(660,56,200,0,48,36,12);
 assert.equal(base,412);
 assert.equal(availableChartHeight(660,56,160,40,48,36,12),base);
 assert.equal(availableChartHeight(730,56,200,0,48,36,12),base+70);
 assert.equal(availableChartHeight(660,56,200,0,0,36,12),base+48);
 assert.equal(availableChartHeight(0,56,200,0,48,36,12),null);
 assert.equal(availableChartHeight(660,56,NaN,0,48,36,12),null);
 const renderer=read("src/components/charts/veto-charts-canvas.tsx");
 assert.ok(renderer.includes("if(bounded)observer.observe(bounded)"));
 assert.ok(renderer.includes("const normalViewportRef=useRef<ChartViewportSize|null>(null)"));
 assert.ok(renderer.includes("stableChartViewport(normalViewportRef.current"));
 assert.equal((renderer.match(/const sample=readStableViewport\(\);/g)||[]).length,2);
 assert.ok(renderer.includes("if(!sample)return;"));
});

test("QRE-007/008: extended intervals keep verified research and only one closable panel",()=>{
 const extended=read("src/components/charts/veto-extended-timeframe-research.tsx");
 assert.ok(extended.includes("useComparisonCandles(market.coin,interval,true,240)"));
 assert.ok(extended.includes("nativeEvidenceMatchesClose(result,expectedClose,asOf,!!replay)"));
 assert.ok(extended.includes("data-research-trade-authorized=\"false\""));
 assert.ok(extended.includes('(!unifiedSections||section!=="chart")&&<div'));
 assert.ok(extended.includes('sectionChange("chart")'));
 assert.ok(extended.includes('if(unifiedSections)sectionChange("intelligence")'));
 assert.ok(shell.includes("marketPicker={designRecovery?researchMarketPicker:undefined}"));
 assert.ok(extended.includes("data-vcd-research-command={professionalShell?"));
 assert.ok(extended.includes("onClick={closeSection}"));
 assert.ok(extended.includes('event.key==="Escape"&&!event.defaultPrevented'));
 assert.ok(shell.includes('section:designSection==="intelligence"||designSection==="decisions"?designSection:"chart"'));
 assert.ok(shell.includes('if(!extendedResearch){setDesignSection("chart");setDesignDesktop(null);}'));
});

test("QRE-013: same-kind duplicate zones are hidden, opposite sides and selected evidence survive",async()=>{
 const {chartVisualPriority}=await import("../src/domain/chart-visual-priority.ts");
 const zone=(id,kind,score)=>({id,kind,score,state:"ACTIVE",price:100,inView:true});
 const rows=[zone("a","support_zone",80),zone("b","support_zone",60),zone("c","resistance_zone",70)];
 const roles=chartVisualPriority(rows,null,"normal").roles;
 assert.equal(roles.get("a"),"primary");assert.equal(roles.get("b"),"hidden");assert.notEqual(roles.get("c"),"hidden");
 const selected=chartVisualPriority(rows,"b","normal").roles;
 assert.equal(selected.get("b"),"primary");assert.equal(selected.get("a"),"hidden");
 assert.equal(rows.length,3);
});
test("QRE-012/016: hidden drawing rail disarms drawing and offscreen candle closes inspector",()=>{
 const renderer=read("src/components/charts/veto-charts-canvas.tsx");
 assert.ok(shell.includes('selectDrawingTool("cursor");setRailHidden(true);setRailExpanded(false)'));
 assert.ok(shell.includes("setRailHidden(false);setRailExpanded(true)"));
 assert.ok(renderer.includes("if(!pinnedVisible)setCandleDetailsOpen(false)"));
 assert.ok(renderer.includes("onClick={closeCandleInspector}"));
});

test("QRE-017/019/020/021/022: primary scope, stale risk and live panel lifetime",()=>{
 const decision=read("src/components/charts/veto-decision-cockpit.tsx");
 assert.ok(shell.includes("if(focus||replay||extendedResearch){setActiveWorkspacePane(0);setExpandedWorkspacePane(null)"));
 assert.ok(shell.includes("Analysis and risk refer to primary chart: "));
 assert.ok(shell.includes("marketReady={marketCapabilities.conditionalScenarios&&!liveSourceUntrusted}"));
 assert.ok(shell.includes("liveWorkspaceVisible&& !focus && !binanceSelected"));
 assert.ok(shell.includes("liveWorkspaceVisible&& !focus && !replay && binanceSelected"));
 assert.ok(decision.includes("const plan = available && currentTrack && evaluation"));
 const mtfDomain=read("src/domain/chart-decision-cockpit.ts");
 assert.ok(decision.includes("timeframes.scope===mtfScope && timeframes.asOf === context.asOf && cockpitMtfReceiptCurrent(timeframes.observedAt,now)"));
 assert.ok(mtfDomain.includes("now>=observedAt&&now-observedAt<120_000"));
 assert.ok(mtfDomain.includes("Number.isSafeInteger(observedAt)&&observedAt>0&&Number.isSafeInteger(now)"));
 assert.ok(decision.includes("cockpitTimeframeCurrent(frame.view.close,frame.interval,now)"));
});
test("QRE-018: catalog paging resets filter and both scroll hosts",()=>{
 const picker=read("src/components/charts/veto-market-picker.tsx");
 assert.ok(picker.includes("old.scope===pageScope?old:{scope:pageScope,index:0}"));
 assert.ok(picker.includes('querySelector<HTMLElement>(".vcd-catalog-scroll")?.scrollTo'));
 assert.ok(picker.includes('market.base + "/" + market.quote + " · " + market.venue + " · " + market.kind'));
});

test("QRE-032/036: exact market identity, current SEC receipt, browser ledger privacy and Eye navigation",()=>{
 const markets=read("src/routes/_shell.markets.tsx"),invest=read("src/routes/_shell.invest.tsx"),ledger=read("src/components/portfolio/portfolio-ledger.tsx"),eye=read("src/components/charts/veto-eye-lite.tsx");
 assert.ok(markets.includes("candidateSnapshot?.symbol===selected?candidateSnapshot:null"));
 assert.ok(!markets.includes("radar.bySymbol[selected] ?? radar.snapshots[0]"));
 assert.ok(invest.includes("result.issuer?.symbol!==symbol"));
 assert.ok(invest.includes("state.attempt===attempt"));
 assert.ok(ledger.includes("window.localStorage.removeItem(storageKey)"));
 assert.ok(ledger.includes("confirmForget&&"));
 assert.ok(ledger.includes("not a private account vault"));
 assert.ok(eye.includes('pendingAnchor.current=null;setWorkspace("overview")'));
 assert.ok(eye.includes("if(pendingAnchor.current!==id)return"));
});

test("QRE-036/037/041: explicit news selection, notification write lock and shared appearance",()=>{
 const news=read("src/components/charts/veto-eye-lite-context.tsx"),inbox=read("src/components/charts/veto-account-notification-inbox.tsx"),ai=read("src/components/ai/veto-ai-dialogue.tsx");
 assert.ok(news.includes("const selected=selectedNewsId?"));
 assert.ok(news.includes('onNewsSelect("")'));
 assert.ok(inbox.includes("writeLock.current || writing || (unread === value"));
 assert.ok(inbox.includes("if(!writeLock.current)setRevision"));
 assert.ok(ai.includes("setVetoAppearancePreference(theme==="));
 assert.ok(ai.includes('window.addEventListener("veto:appearance-change",onAppearance)'));
});

test("QRE-042/050: AI original mark, localized links, scoped focus and motion",()=>{
 const ai=read("src/components/ai/veto-ai-dialogue.tsx"),styles=read("src/components/ai/veto-ai-dialogue.css");
 assert.ok(ai.includes('src="/veto-mark.svg"'));
 assert.ok(ai.includes('localizedPublicHref("/veto-charts",locale)'));
 assert.ok(ai.includes('localizedPublicHref("/login",locale)'));
 assert.doesNotMatch(ai,/localizedPublicHref\("(?:\/invest|\/portfolio|\/community|\/sculpt)"(?:,|\))/);
 assert.ok(ai.includes('Research response received'));
 assert.ok(!ai.includes('className="vai-messages" aria-live="polite"'));
 assert.ok(styles.includes("--vai-focus:var(--veto-ds-research-focus-dark,#efc9d1)"));
 assert.ok(styles.includes("--vai-focus:var(--veto-ds-research-focus-light,#681a2b)"));
 assert.ok(styles.includes("prefers-reduced-motion:reduce"));
 assert.ok(styles.includes("max-height:480px) and (orientation:landscape)"));
});


test("QRE: extended drawing edits use original scoped atomic history and release stale selection",()=>{
 const source=read("src/components/charts/veto-extended-timeframe-research.tsx");
 assert.ok(source.includes('applyDrawingHistoryAction(old,market.coin,interval,observed,action,true)'));
 assert.ok(source.includes('if(!canEdit)return;\n   drawingStore.mutate'));
 assert.ok(source.includes('onTranslateDrawing={translateDrawing}'));
 assert.ok(source.includes('onClearDrawing={()=>setSelectedDrawingId(null)}'));
 assert.ok(source.includes('kind:"translate",original,timeDelta,priceDelta'));
 assert.ok(source.includes('kind:"undo"'));
 assert.ok(source.includes('kind:"redo"'));
 assert.ok(!source.includes('commitDrawingHistory('));
});


test("QRE performance: hidden mini-chart does not recalculate studies or paths and visible count is memoized",()=>{
 const pane=read("src/components/charts/veto-chart-workspace.tsx");
 assert.ok(pane.includes('const miniPlotVisible=visible.length>0&&(!reviewLayout||(miniResearch&&activePane===paneIndex))'));
 assert.ok(pane.includes('useMemo(() => miniPlotVisible&&pane.study'));
 assert.ok(pane.includes('miniPlotVisible?miniPlotRange(visible,values,start)'));
 assert.ok(pane.includes('miniPlotVisible?studyPath(values,start,history.length-1'));
 assert.ok(pane.includes('{miniPlotVisible && <>'));
 assert.ok(pane.includes('analyzeNativeFixedChart(venue?fullRows:[]'));
 assert.ok(pane.includes('const fullStudies=useMemo<ChartStudy[]>'));
 assert.ok(read("src/components/charts/veto-charts-canvas.tsx").includes('const visibleCandles=useMemo(()=>g?visibleClosedCandles'));
});


test("identical admitted comparison data reuses the exact array without losing corrections",()=>{
 const row={openTime:0,closeTime:59999,open:100,high:110,low:90,close:105,volume:20,trades:10};
 const previous=[row],same=[{...row}];
 assert.equal(reuseWorkspaceCandles(previous,same,true),previous);
 assert.equal(reuseWorkspaceCandles(previous,same,false),same);
 for(const key of Object.keys(row)){
  const corrected=[{...row,[key]:row[key]+1}];
  assert.equal(reuseWorkspaceCandles(previous,corrected,true),corrected,key);
 }
 const longer=[...same,{...row,openTime:60000,closeTime:119999}];
 assert.equal(reuseWorkspaceCandles(previous,longer,true),longer);
 assert.deepEqual(previous,[row]);
});
test("comparison analysis only recomputes on source, time slice or venue changes",()=>{
 assert.ok(workspace.includes("[rows,pane.interval,paneEnd,viewCount,bars,endTime]"));
 assert.ok(workspace.includes("},[fullRows,venue,pane.interval]);"));
 assert.ok(workspace.includes("status===\"current\"?fullAnalysis:{...fullAnalysis,status:fullAnalysis.rows.length?\"STALE\""));
 assert.ok(workspace.includes("fetchedAt,scope,status}"));
});


test("comparison pane projection omits absent optional bar preset under strict typing",()=>{
 assert.ok(workspace.includes("...(bars===undefined?{}:{bars})"));
 assert.ok(workspace.includes("[rows,pane.interval,paneEnd,viewCount,bars,endTime]"));
});


test("prepared linked cursor lookup preserves exact candle boundaries, gaps and first-match fallback",async()=>{
 const {prepareWorkspaceBarLookup,workspaceBarAt}=await import("../src/domain/chart-workspace.ts");
 const rows=Array.from({length:3000},(_,i)=>({openTime:i*60000,closeTime:i*60000+59999}));
 const lookup=prepareWorkspaceBarLookup(rows);
 for(const time of [null,NaN,Infinity,-1,0,59999,60000,900000,rows.at(-1).closeTime,rows.at(-1).closeTime+1,1.5])
  assert.equal(lookup(time),workspaceBarAt(rows,time));
 for(let i=0;i<rows.length;i+=37){assert.equal(lookup(rows[i].openTime),i);assert.equal(lookup(rows[i].closeTime),i);}
 const gaps=[rows[0],rows[2]];assert.equal(prepareWorkspaceBarLookup(gaps)(60000),-1);
 const overlap=[{openTime:10,closeTime:30},{openTime:20,closeTime:40}];
 const unordered=[rows[2],rows[0]];
 for(const array of [overlap,unordered,[{openTime:0,closeTime:NaN},rows[2]],[]])
  for(const time of [null,0,25,40,120000,179999])assert.equal(prepareWorkspaceBarLookup(array)(time),workspaceBarAt(array,time));
});

test("three linked panes bound lookup work to logarithmic probes after one validation pass",async()=>{
 const {prepareWorkspaceBarLookup}=await import("../src/domain/chart-workspace.ts");
 let reads=0;
 const rows=Array.from({length:3000},(_,i)=>({get openTime(){reads++;return i*60000;},get closeTime(){reads++;return i*60000+59999;}}));
 const lookups=[0,1,2].map(()=>prepareWorkspaceBarLookup(rows));
 reads=0;
 for(let frame=0;frame<120;frame++){
  const index=2000+frame;
  for(const lookup of lookups)assert.equal(lookup(index*60000+1),index);
 }
 assert.ok(reads<=120*3*24,"at most two reads per binary probe, 12 probes per lookup");
 assert.ok(workspace.includes("const miniCandleMarks=useMemo"));
 assert.ok(workspace.includes("[miniPlotVisible,visible,x,y]"));
 assert.ok(workspace.includes("prepareWorkspaceBarLookup(visible),[visible]"));
 const canvas=read("src/components/charts/veto-charts-canvas.tsx");
 assert.ok(canvas.includes("prepareWorkspaceBarLookup(result.rows),[result.rows]"));
});

test("Linked zoom preserves independent pane history and future padding",async()=>{
 const {workspacePaneViewport,updateWorkspacePaneViewport}=await import("../src/domain/chart-workspace.ts");
 const shared=3600000*100-1;
 const latest={market:"BTC",interval:"1h",viewCount:60,futureBars:12};
 const inherited=workspacePaneViewport(latest,shared);
 const zoom=updateWorkspacePaneViewport(latest,{...inherited,count:30},shared);
 assert.equal(zoom.end,undefined);
 assert.equal(zoom.futureBars,12);
 assert.equal(zoom.viewCount,30);
 assert.equal(workspacePaneViewport(zoom,null).endTime,null);
 assert.equal(workspacePaneViewport(zoom,null).futureBars,12);
 const local={...latest,end:shared+3600000};
 const changed=updateWorkspacePaneViewport(local,{...workspacePaneViewport(local,shared),count:90},shared);
 assert.equal(changed.end,local.end);
 assert.equal(changed.viewCount,90);
 const older={...local,end:shared-3600000};
 assert.equal(updateWorkspacePaneViewport(older,{...workspacePaneViewport(older,shared),count:20},shared).end,older.end);
 const pan=updateWorkspacePaneViewport(latest,{count:30,endTime:shared-3600000},shared);
 assert.equal(pan.end,shared-3600000);
 assert.equal(pan.futureBars,0);
 const independent=updateWorkspacePaneViewport(latest,{count:42,endTime:shared});
 assert.equal(independent.end,shared);
 assert.equal(independent.futureBars,0);
 assert.equal(latest.viewCount,60);
});

test("Price label layout matches nearest-pixel reference and stays bounded on extreme geometry",async()=>{
 const {layoutChartPriceLabels}=await import("../src/domain/chart-label-layout.ts");
 const reference=(items,top,bottom,gap)=>{
  const placed=[],min=Math.ceil(top+12),max=Math.floor(bottom-10);
  for(const item of [...items].sort((a,b)=>Number(b.selected)-Number(a.selected)||b.priority-a.priority||a.idealY-b.idealY||a.id.localeCompare(b.id))){
   const ideal=Math.max(min,Math.min(max,Math.round(item.idealY)));
   let y=null;
   for(let d=0;d<=max-min&&y===null;d++)for(const pos of d?[ideal-d,ideal+d]:[ideal]){
    if(pos>=min&&pos<=max&&placed.every(p=>Math.abs(p.y-pos)>=gap)){y=pos;break;}
   }
   if(y!==null)placed.push({id:item.id,y,idealY:item.idealY,shifted:Math.abs(y-item.idealY)>2});
  }
  return placed;
 };
 for(const height of [30,44,80,180,360,720])for(const gap of [12,19,32])for(let seed=0;seed<10;seed++){
  const items=Array.from({length:24},(_,i)=>({id:String(i),idealY:((i*37+seed*13)%height),priority:(i*17+seed)%11,selected:i===seed}));
  assert.deepEqual(layoutChartPriceLabels(items,0,height,gap),reference(items,0,height,gap));
 }
 const items=Array.from({length:80},(_,i)=>({id:String(i),idealY:50,priority:80-i,selected:i===0}));
 const huge=layoutChartPriceLabels(items,0,1e12,19);
 assert.equal(huge.length,80);
 assert.equal(huge[0].y,50);
 assert.ok(huge.every((p,i)=>huge.slice(0,i).every(q=>Math.abs(p.y-q.y)>=19)));
 assert.deepEqual(layoutChartPriceLabels(items,0,1e20),[]);
 assert.deepEqual(layoutChartPriceLabels(items,NaN,100),[]);
});

test("Visual priority excludes invisible or ambiguous objects; highlights retain mode budgets",async()=>{
 const {chartVisualPriority}=await import("../src/domain/chart-visual-priority.ts");
 const {chartHighlightTiers}=await import("../src/domain/chart-smart-highlight.ts");
 const zone=(id,score,patch={})=>({id,kind:"support_zone",state:"ACTIVE",price:100+score,score,inView:true,confirmedAt:1000,...patch});
 const valid=[zone("a",80),zone("b",70),zone("c",60),zone("d",50)];
 const invalid=[zone("off",1000,{inView:false}),zone("dup",900),zone("dup",800),zone("nan",NaN),zone("price",700,{price:0})];
 const input=[...invalid,...valid];
 const result=chartVisualPriority(input,"off","dense");
 for(const item of invalid)assert.equal(result.roles.get(item.id),"hidden");
 assert.deepEqual([...result.primary],["a","b","c"]);
 assert.equal(result.roles.get("d"),"secondary");
 assert.equal(chartVisualPriority(input,"b","dense").primary.has("b"),true);
 assert.deepEqual([...chartVisualPriority([...input].reverse(),"off","dense").primary],[...result.primary]);
 const candidates=Array.from({length:12},(_,i)=>zone("h"+i,100-i,{kind:"structure_event",state:"CONFIRMED"}));
 const duplicate=[zone("ambiguous",1000,{selected:true}),zone("ambiguous",999)];
 const malformed=[zone("bad",1000,{confirmedAt:NaN,selected:true}),zone("future-invalid",1000,{confirmedAt:-1,selected:true})];
 for(const mode of ["off","subtle","smart","pro"])for(const width of [180,320,480]){
  const tiers=chartHighlightTiers([...duplicate,...malformed,...candidates],mode,width);
  for(const item of [...duplicate,...malformed])assert.equal(tiers.get(item.id),"STANDARD");
  const values=[...tiers.values()];
  const critical=values.filter(t=>t==="CRITICAL").length,important=values.filter(t=>t==="IMPORTANT").length;
  assert.equal(critical,mode==="off"||mode==="subtle"?0:mode==="pro"&&width>=380?2:1);
  assert.equal(important,mode==="off"?0:mode==="subtle"?1:width<230?2:mode==="pro"&&width>=380?4:3);
 }
 const selected=chartHighlightTiers([...candidates,zone("chosen",0,{selected:true})],"smart",180);
 assert.equal(selected.get("chosen"),"CRITICAL");
});

test("Inspector selection is unique, enabled and independent of absent Fibonacci evidence",async()=>{
 const {resolveV60Selection,toggleV60Layer,v60VisualPreset}=await import("../src/domain/veto-charts-v60-display.ts");
 const zone={id:"zone",layer:"levels"},fib={id:"fib",layer:"fibonacci"};
 const view={mode:"intelligence",layers:["levels"],selectedId:"zone",viewport:{count:60,endTime:null},studies:[{id:"ema",period:20}]};
 const layerOf=o=>o.layer;
 assert.equal(resolveV60Selection([zone,fib],view,layerOf),zone);
 for(const objects of [[],[fib],[zone,{...zone}]])assert.equal(resolveV60Selection(objects,view,layerOf),null);
 assert.equal(resolveV60Selection([zone],{...view,mode:"clean"},layerOf),null);
 assert.equal(resolveV60Selection([zone],{...view,layers:[]},layerOf),null);
 assert.equal(resolveV60Selection([zone],{...view,selectedId:null},layerOf),null);
 const enabled=toggleV60Layer(view,"fibonacci","levels",null);
 assert.equal(enabled.selectedId,"zone");
 assert.deepEqual(enabled.layers,["levels","fibonacci"]);
 assert.equal(toggleV60Layer(view,"fibonacci","levels","fib").selectedId,"fib");
 assert.equal(toggleV60Layer(view,"levels","levels",null).selectedId,null);
 assert.equal(toggleV60Layer(view,"trendlines","levels",null).selectedId,"zone");
 for(const mode of ["clean","smart","pro"]){
  const next={...view,...v60VisualPreset(mode)};
  assert.equal(next.viewport,view.viewport);assert.equal(next.studies,view.studies);
  assert.equal(next.selectedId,null);
 }
 assert.deepEqual(view.layers,["levels"]);
 const shell=read("src/components/charts/veto-charts-experience.tsx");
 assert.ok(shell.includes("resolveV60Selection(objects,view,chartObjectLayer)"));
 assert.ok(shell.includes('if(result.status==="READY"&&view.selectedId&&!selected)'));
});

test("Visible structure labels survive a historical pan and off-scale prices do not consume label budget",async()=>{
 const {latestVisibleStructureId,evidencePriceLabelInView}=await import("../src/domain/chart-visual-priority.ts");
 const items=[{id:"old",kind:"structure_event",confirmedAt:100},{id:"new",kind:"structure_event",confirmedAt:200},{id:"zone",kind:"support_zone",confirmedAt:300}];
 assert.equal(latestVisibleStructureId(items),"new");
 assert.equal(latestVisibleStructureId(items,new Map([["old","primary"],["new","hidden"]])),"old");
 assert.equal(latestVisibleStructureId(items,new Map()),undefined);
 for(const p of [90,100,110])assert.equal(evidencePriceLabelInView(p,90,110),true);
 for(const p of [89.99,110.01,NaN,Infinity])assert.equal(evidencePriceLabelInView(p,90,110),false);
 assert.equal(evidencePriceLabelInView(100,110,90),false);
});
test("Subtle highlighting never promotes contextual opacity, hidden evidence remains hidden",async()=>{
 const {chartHighlightedOpacity}=await import("../src/domain/chart-smart-highlight.ts");
 for(const mode of ["off","subtle","smart","pro"])for(const tier of ["STANDARD","IMPORTANT","CRITICAL"])for(const base of [0,.27,.55,1]){
  const normal=chartHighlightedOpacity(base,tier,mode,false);
  const dim=chartHighlightedOpacity(base,tier,mode,true);
  assert.equal(dim,Math.min(base,.22));
  assert.ok(normal>=base&&normal<=1);
  if(!base||mode==="off"||mode==="subtle"||tier==="STANDARD")assert.equal(normal,base);
 }
});

test("Inline conditional badge uses the same occupied rectangles and keeps the trigger unchanged",async()=>{
 const {layoutChartStructureBadges}=await import("../src/domain/chart-label-layout.ts");
 const overlaps=(a,b)=>a.x<b.x+b.width+3&&a.x+a.width+3>b.x&&a.y<b.y+b.height+3&&a.y+a.height+3>b.y;
 for(const width of [124,180,240,320,480,720])for(const height of [40,60,86,140,240,480])for(let seed=0;seed<12;seed++){
  const plot={x:10,y:20,width,height};
  const candidate={id:"scenario",x:14,y:20+seed*3,width:Math.min(width-8,320),height:22,selected:true,priority:100};
  const reserved=Array.from({length:seed},(_,i)=>({x:10+((i*67+seed*5)%width),y:20+((i*23+seed*11)%height),width:48+i%3*15,height:18}));
  const before=JSON.stringify({candidate,reserved});
  const placements=layoutChartStructureBadges([candidate],reserved,plot);
  assert.equal(JSON.stringify({candidate,reserved}),before);
  assert.deepEqual(placements,layoutChartStructureBadges([candidate],[...reserved].reverse(),plot));
  for(const p of placements){
   const box={...p,width:candidate.width,height:candidate.height};
   assert.ok(box.x>=plot.x&&box.y>=plot.y&&box.x+box.width<=plot.x+plot.width&&box.y+box.height<=plot.y+plot.height);
   assert.ok(reserved.every(r=>!overlaps(box,r)));
  }
 }
 const canvas=read("src/components/charts/veto-charts-canvas.tsx");
 const inline=canvas.slice(canvas.indexOf("const inlineScenarioBadge=useMemo"),canvas.indexOf("const loadedCloseTimes"));
 for(const part of ["priceLabelPositions","structureBadgePositions","scenarioBadgePositions","layoutChartStructureBadges","evidencePriceLabelInView"])assert.ok(inline.includes(part));
 assert.ok(canvas.includes('y1={g.y(visibleScenario.trigger)}'));
 assert.ok(canvas.includes('x={inlineScenarioBadge.x}'));
 assert.ok(canvas.includes('y={inlineScenarioBadge.y + 14}'));
});

test("Premium light and dark palette is applied at the actual main and extended chart roots",()=>{
 const css=read("src/components/charts/veto-chart-design-recovery.css");
 const shell=read("src/components/charts/veto-charts-experience.tsx");
 assert.ok(shell.includes('data-vcd-research-controls={designRecovery&&researchActive?"true":undefined}'));
 assert.ok(shell.includes("data-theme={terminalTheme}"));
 const root=':is([data-vcd-review="true"],[data-vcd-research-controls="true"])';
 const luminance=hex=>hex.slice(1).match(/../g).map(s=>parseInt(s,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
 const contrast=(a,b)=>(Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
 for(const theme of ["light","dark"]){
  const selector=root+'[data-theme="'+theme+'"]{';
  const start=css.indexOf(selector);assert.ok(start>=0);
  const body=css.slice(start+selector.length,css.indexOf("}",start));
  const tokens=Object.fromEntries([...body.matchAll(/(--[\w-]+):(#(?:[0-9a-fA-F]{6}))\b/g)].map(m=>[m[1],m[2]]));
  assert.equal(tokens["--v19-bg"],theme==="light"?"#F5F5F6":"#0A0A0C");
  for(const bg of ["--v19-panel","--v19-control","--v19-plot"]){
   for(const fg of ["--v19-text","--v19-muted","--v19-subtle","--v19-bull","--v19-bear"]){
    assert.ok(contrast(tokens[fg],tokens[bg])>=4.5,theme+" "+fg+" "+bg);
   }
   for(const fg of ["--v19-line-strong","--vcd-focus","--vcd-active-edge"]){
    assert.ok(contrast(tokens[fg],tokens[bg])>=3,theme+" "+fg+" "+bg);
   }
  }
  assert.ok(contrast("#F5F5F6","#681A2B")>=4.5);
  assert.equal(tokens["--v19-bull"],tokens["--v19-ink-bull"]);
  assert.equal(tokens["--v19-bear"],tokens["--v19-ink-bear"]);
 }
 assert.ok(css.includes("border-color:var(--vcd-active-edge)"));
 assert.ok(css.includes("outline:2px solid var(--vcd-focus)"));
});

test("comparison market browser contract uses the actual accessible combobox name",()=>{
 const workspace=read("src/components/charts/veto-chart-workspace.tsx");
 const browser=read("tests/veto-chart-workstation-browser.mjs");
 assert.ok(workspace.includes('aria-label={ru?"Рынок сравнения":"Comparison market"}'));
 assert.ok(browser.includes('getByRole("combobox",{name:"Comparison market",exact:true})'));
 assert.ok(browser.includes('await marketControl.selectOption("ETH")'));
 assert.ok(browser.includes('await marketControl.inputValue(),"ETH"'));
 assert.ok(browser.includes('getByText(/ETH · Closed candles/).waitFor()'));
});
