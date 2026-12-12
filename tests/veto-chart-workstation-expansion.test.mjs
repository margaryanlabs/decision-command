import assert from "node:assert/strict";
import test from "node:test";
import { readChartWorkspace, workspaceBarAt, workspaceWindow, workspacePaneWindow } from "../src/domain/chart-workspace.ts";
import { chartDepthHistory, deriveChartTradeFlow } from "../src/domain/chart-order-flow.ts";
import { chartPriceCrossing, chartAlertMarket } from "../src/domain/chart-price-alert.ts";
import { replayPositionResult } from "../src/domain/chart-replay-position.ts";
import { calculateChartStudy } from "../src/domain/chart-studies.ts";

const base = 1_800_000_000_000;
const step = 300_000;
const bar = (i, open, close, low = Math.min(open, close), high = Math.max(open, close)) => ({
  openTime: base + i * step, closeTime: base + (i + 1) * step - 1,
  open, close, low, high, volume: 100, trades: 5,
});
const kind = "5m";

test("read-only layouts preserve independent exact venue IDs and reject malformed storage", () => {
  const defaultWorkspace = readChartWorkspace(null);
  assert.equal(defaultWorkspace.size, 1);
  const workspace = readChartWorkspace({ size: 4, linked: false, layouts: { 4: [
    { market: "BINANCE:USDM:ETHUSDT", interval: "4h" },
    { market: "../wrong", interval: "2m" },
    { market: "ETH", interval: "1h" },
    { market: "BTC", interval: "5m" },
  ] } });
  assert.deepEqual(workspace.layouts[4], [
    { market: "BINANCE:USDM:ETHUSDT", interval: "4h" },
    { market: null, interval: "1h" },
    { market: "ETH", interval: "1h" },
  ]);
  assert.equal(workspace.linked, false);
  assert.equal(workspace.layouts[2].length, 1);
});

test("linked cursors ignore gaps, and historical viewport excludes future closes", () => {
  const candles = [bar(0, 2, 3), bar(2, 5, 6), bar(3, 6, 7)];
  assert.equal(workspaceBarAt(candles, base + step), -1);
  assert.equal(workspaceBarAt(candles, base + 2 * step), 1);
  assert.deepEqual(workspaceWindow(candles, candles[1].closeTime - 1, 40), candles.slice(0, 1));
  assert.deepEqual(workspaceWindow(candles, candles[1].closeTime, 40), candles.slice(0, 2));
});

test("footprint uses executions, deduplicates ID and does not combine venue symbols", () => {
  const trade = { id: "t1", symbol: "BTC", time: base + 1, size: 2, price: 50, side: "B" };
  const flow = deriveChartTradeFlow([
    trade, trade, { ...trade, id: "t2", side: "A", size: 1 },
    { ...trade, id: "t3", time: base + 50_000, price: 51, size: .2 },
    { ...trade, id: "other", symbol: "ETH", size: 900 },
    { ...trade, id: "too-old", time: base - 301_000 },
  ], "BTC", base + 90_000, 60_000);
  assert.deepEqual(flow.profile, [
    { price: 51, buy: .2, sell: 0, count: 1 },
    { price: 50, buy: 2, sell: 1, count: 2 },
  ]);
  assert.equal(flow.footprint.length, 1);
  assert.ok(Math.abs(flow.footprint[0].delta - 1.2) < 1e-12);
});

test("depth keeps source times, gaps and latest snapshot in each bucket", () => {
  const book = { symbol: "BTC", observedAt: base, bids: [], asks: [] };
  const selected = chartDepthHistory([
    book, { ...book, observedAt: base + 3_000 },
    { ...book, observedAt: base + 11_000 },
    { ...book, observedAt: base + 12_000, symbol: "ETH" },
    { ...book, observedAt: base + 20_000 },
  ], "BTC", base + 15_000);
  assert.deepEqual(selected.map(book => book.observedAt), [base + 3_000, base + 11_000]);
});

test("alerts require a completed contiguous crossing after the rule existed", () => {
  const rows = [bar(0, 90, 92), bar(1, 92, 101), bar(2, 101, 102), bar(3, 102, 82)];
  const input = { interval: kind, createdAt: base + step, requestedAt: base + 3 * step + 3_000, direction: "ABOVE", level: 100 };
  assert.equal(chartPriceCrossing(rows, input).closeTime, rows[1].closeTime);
  assert.equal(chartPriceCrossing(rows, { ...input, direction: "BELOW" }), null);
  assert.equal(chartPriceCrossing([rows[0], rows[2]], input), null);
  assert.equal(chartPriceCrossing(rows, { ...input, createdAt: rows[1].closeTime + 1 }), null);
  assert.equal(chartPriceCrossing(rows, { ...input, requestedAt: base + 8 * step }), null);
  assert.equal(chartAlertMarket("BINANCE:SPOT:BTCUSDT"), true);
  assert.equal(chartAlertMarket("BINANCE:SPOT:../"), false);
});

test("replay fills only from the visible prefix and resolves ambiguous bars conservatively", () => {
  const rows = [bar(0, 98, 100), bar(1, 99, 106, 94, 111), bar(2, 106, 108)];
  const draft = { after: rows[0].closeTime, side: "LONG", stop: 95, target: 110, quoteNotional: 990, feeBps: 10 };
  assert.deepEqual(replayPositionResult(rows.slice(0, 1), kind, draft), { state: "WAITING" });
  const result = replayPositionResult(rows, kind, draft);
  assert.equal(result.outcome, "STOP");
  assert.equal(result.entry, 99);
  assert.equal(result.exit, 95);
  assert.equal(result.pnl, -41.94);
  assert.deepEqual(replayPositionResult([rows[0], rows[2]], kind, draft), { state: "GAP" });
  const gapThroughStop = replayPositionResult([rows[0], bar(1, 99, 99), bar(2, 90, 93, 88, 112)], kind, draft);
  assert.equal(gapThroughStop.exit, 90);
});

test("oscillator warmup and gap behavior follow known closed candle prefixes", () => {
  const rows = [bar(0, 90, 91), bar(1, 91, 92), bar(2, 92, 93), bar(4, 93, 92), bar(5, 92, 91), bar(6, 91, 90)];
  assert.deepEqual(calculateChartStudy(rows, step, { id: "rsi", period: 2 })[0], [null,null,100,null,null,0]);
  assert.deepEqual(calculateChartStudy(rows, step, { id: "atr", period: 2 })[0], [null,null,1,null,null,1]);
  const trend = Array.from({ length: 50 }, (_, i) => bar(i, 99 + i, 100 + i));
  const [macd, signal] = calculateChartStudy(trend, step, { id: "macd", period: 9 });
  assert.equal(macd[24], null);
  assert.equal(macd[25], 7);
  assert.equal(signal[32], null);
  assert.equal(signal[33], 7);
});

test("an independent workspace pane restores validated study, range and anchored close", () => {
  const end = 1_799_999;
  const state = readChartWorkspace({ size: 4, layouts: { 4: [
    { market: "HYPE", interval: "5m", bars: 18, study: "ema20", end },
    { market: "BTC", interval: "5m", bars: -1, study: "other", end: end + 1 },
  ] } });
  assert.deepEqual(state.layouts[4][0], { market: "HYPE", interval: "5m", bars: 18, study: "ema20", end });
  assert.deepEqual(state.layouts[4][1], { market: "BTC", interval: "5m" });
  const rows = Array.from({ length: 12 }, (_, index) => ({
    openTime: index * 300_000, closeTime: (index + 1) * 300_000 - 1, close: index + 1,
  }));
  assert.equal(workspacePaneWindow(rows, state.layouts[4][0], null).visible.at(-1).closeTime, end);
  assert.equal(workspacePaneWindow(rows, state.layouts[4][0], 899_999).visible.at(-1).closeTime, 899_999);
  assert.equal(workspacePaneWindow(rows, state.layouts[4][1], null).visible.at(-1).closeTime, rows.at(-1).closeTime);
});

test("extended comparison intervals preserve aligned workspace state, closed bars and linked historical cutoff",async()=>{
 const {WORKSPACE_INTERVALS,readChartWorkspace,canReadWorkspaceCandle,workspacePaneWindow,workspaceBarAt}=await import("../src/domain/chart-workspace.ts");
 const {NATIVE_FIXED_CHART_INTERVALS,nativeCandleSpan}=await import("../src/domain/chart-native-intervals.ts");
 const {isChartCloseCurrent,nextChartCandlePollDelay}=await import("../src/domain/chart-source-receipt.ts");
 assert.equal(WORKSPACE_INTERVALS.length,11);
 for(const interval of WORKSPACE_INTERVALS){
   const span=NATIVE_FIXED_CHART_INTERVALS[interval];
   for(const venue of ["hyperliquid","binance-spot","binance-usdm"])assert.equal(nativeCandleSpan(venue,interval),span);
   const end=Math.floor(1800000000000/span)*span-1;
   const rows=Array.from({length:4},(_,i)=>({openTime:end+1+(i-4)*span,closeTime:end+(i-3)*span,open:10,high:12,low:9,close:11,volume:2,trades:3}));
   const state=readChartWorkspace({size:2,layouts:{2:[{market:"BTC",interval,end:rows[1].closeTime,study:"ema20"}]}});
   assert.equal(state.layouts[2][0].interval,interval);
   assert.equal(state.layouts[2][0].end,rows[1].closeTime);
   assert.equal(workspacePaneWindow(rows,state.layouts[2][0],rows[0].closeTime).visible.at(-1).closeTime,rows[0].closeTime);
   assert.equal(canReadWorkspaceCandle(rows[3],interval,end),false);
   assert.equal(canReadWorkspaceCandle(rows[3],interval,end+1),true);
   assert.equal(canReadWorkspaceCandle({...rows[3],closeTime:end+2},interval,end+3),false);
   assert.equal(workspaceBarAt(rows,rows[2].openTime),2);
   assert.equal(isChartCloseCurrent(end,interval,end+2001),true);
   assert.equal(isChartCloseCurrent(end-span,interval,end+2001),false);
   assert.ok(nextChartCandlePollDelay(interval,end+2001,end,false)>0);
 }
 for(const interval of ["1s","6h","1w","1M","constructor"]){
   const state=readChartWorkspace({size:2,layouts:{2:[{market:"BTC",interval}]}});
   assert.equal(state.layouts[2][0].interval,"1h");
 }
});

test("comparison technical context is source-bound, historical-prefix-only and withheld on stale or insufficient data",async()=>{
 const {workspaceTechnicalSummary,workspacePaneWindow}=await import("../src/domain/chart-workspace.ts");
 const span=1800000,now=Math.floor(1800000000000/span)*span;
 const rows=Array.from({length:110},(_,i)=>{const openTime=now+(i-110)*span,close=100+i*.1+Math.sin(i/3);return {openTime,closeTime:openTime+span-1,open:close-.1,high:close+.5,low:close-.5,close,volume:10+i,trades:12}});
 const market={coin:"BTC",base:"BTC",quote:"USD",kind:"perp",venue:"Hyperliquid",label:"Bitcoin"};
 const live=workspaceTechnicalSummary(rows,market,"30m","current",false,now+2000);
 assert.equal(live.bars,110);
 assert.equal(live.asOf,now-1);
 assert.equal(live.historical,false);
 const cut=rows[79].closeTime;
 const historical=workspacePaneWindow(rows,{market:null,interval:"30m"},cut).history;
 const past=workspaceTechnicalSummary(historical,market,"30m","current",true,now+2000);
 assert.equal(past.bars,80);
 assert.equal(past.asOf,cut);
 assert.equal(past.historical,true);
 assert.ok(live.objects.length>0);
 assert.ok(past.objects.length>0);
 assert.ok(past.objects.every(o=>o.interval==="30m"&&o.symbol==="BTC"&&o.confirmedAt<=cut&&o.candleRefs.every(time=>time<=cut)));
 assert.ok(past.layers.every(l=>l.confirmedAt<=cut&&past.objects.some(o=>o.id===l.id)));

 assert.deepEqual(past,workspaceTechnicalSummary(rows.slice(0,80),market,"30m","current",true,now+2000));
 assert.equal(workspaceTechnicalSummary(rows,market,"30m","stale",false,now+2000),null);
 assert.equal(workspaceTechnicalSummary(rows,market,"30m","current",false,now+2000,now+2001),null);
 assert.equal(workspaceTechnicalSummary(rows,market,"30m","current",false,now+2000,now-180001),null);
 assert.equal(workspaceTechnicalSummary(rows,market,"30m","current",false,now+2000,now-1),null);
 assert.equal(workspaceTechnicalSummary(rows,{...market,coin:"BINANCE:SPOT:BTCUSDT"},"30m","current",false,now+2000),null);
 assert.equal(workspaceTechnicalSummary(rows,{...market,venue:"Binance",binanceMarket:"spot",binanceSymbol:"BTCUSDT"},"30m","current",false,now+2000),null);
 assert.ok(workspaceTechnicalSummary(rows,{...market,coin:"BINANCE:SPOT:BTCUSDT",venue:"Binance",kind:"spot",binanceMarket:"spot",binanceSymbol:"BTCUSDT"},"30m","current",false,now+2000));

 assert.equal(workspaceTechnicalSummary(rows,market,"30m","current",false,now+span+2000),null);
 assert.equal(workspaceTechnicalSummary(rows,null,"30m","current",false,now+2000),null);
 assert.equal(workspaceTechnicalSummary(rows.slice(-40),market,"30m","current",false,now+2000),null);
 assert.equal(workspaceTechnicalSummary(rows.filter((_,i)=>i!==80),market,"30m","current",false,now+2000),null);
 assert.equal(workspaceTechnicalSummary(rows,market,"3m","current",false,now+2000),null);
});

test("linked comparison cursor ownership survives late leave and unmount from another pane",async()=>{
 const {publishChartWorkspaceCursor}=await import("../src/domain/chart-workspace.ts");
 const a=publishChartWorkspaceCursor(null,"comparison:4:0:BTC:30m",100);
 assert.equal(a.time,100);
 assert.equal(publishChartWorkspaceCursor(a,a.owner,100),a);
 const b=publishChartWorkspaceCursor(a,"comparison:4:1:ETH:1h",200);
 assert.equal(publishChartWorkspaceCursor(b,a.owner,null),b);
 const c=publishChartWorkspaceCursor(b,"native",300);
 assert.equal(publishChartWorkspaceCursor(c,b.owner,null),c);
 assert.equal(publishChartWorkspaceCursor(c,"native",NaN),c);
 assert.equal(publishChartWorkspaceCursor(c,"native",-1),c);
 assert.equal(publishChartWorkspaceCursor(c,"native",null),null);
});


test("research and comparison admit only exact catalog venue and market identity",async()=>{
 const {workspaceMarketVenue}=await import("../src/domain/chart-workspace.ts");
 const base={coin:"BTC",base:"BTC",quote:"USD",kind:"perp",venue:"Hyperliquid",label:"Bitcoin"};
 const spot={...base,coin:"BINANCE:SPOT:BTCUSDT",venue:"Binance",kind:"spot",binanceMarket:"spot",binanceSymbol:"BTCUSDT"};
 const perp={...spot,coin:"BINANCE:USDM:BTCUSDT",kind:"perp",binanceMarket:"usdm"};
 assert.equal(workspaceMarketVenue(base),"hyperliquid");
 assert.equal(workspaceMarketVenue({...base,coin:"xyz:NVDA"}),"hyperliquid");
 assert.equal(workspaceMarketVenue({...base,coin:"@107",kind:"spot"}),"hyperliquid");
 assert.equal(workspaceMarketVenue(spot),"binance-spot");
 assert.equal(workspaceMarketVenue(perp),"binance-usdm");
 for(const market of [null,{...base,coin:"BINANCE:SPOT:BTCUSDT"},{...spot,kind:"perp"},{...spot,coin:"BINANCE:SPOT:ETHUSDT"},{...perp,binanceMarket:undefined},{...perp,binanceSymbol:"btcusdt",coin:"BINANCE:USDM:btcusdt"},{...base,coin:"BAD..SYMBOL"},{...base,venue:"Other"}]){
  assert.equal(workspaceMarketVenue(market),null);
 }
});


test("dedicated owner review opens one professional workspace without URL flags and keeps production isolated",async()=>{
 const {professionalReviewOptions}=await import("../src/domain/chart-professional-layout.ts");
 const host="veto-chart-professional-review.pages.dev";
 const owner={professional:true,native:true,compareOpen:false,nativeInteractive:false};
 assert.deepEqual(professionalReviewOptions(true,host,""),owner);
 assert.deepEqual(professionalReviewOptions(true,"d4f6168d."+host,"?lang=ru"),owner);
 assert.deepEqual(professionalReviewOptions(true,host,"?lang=en"),owner);
 const disabled={professional:false,native:false,compareOpen:false,nativeInteractive:false};
 assert.deepEqual(professionalReviewOptions(false,host,"?professional=1&nativeCanvas=1"),disabled);
 assert.deepEqual(professionalReviewOptions(true,"vetointelligence.com",""),disabled);
 assert.deepEqual(professionalReviewOptions(true,host+".example.com",""),disabled);
 assert.deepEqual(professionalReviewOptions(true,"localhost",""),disabled);
 assert.deepEqual(professionalReviewOptions(true,host,"?professional=0"),disabled);
 assert.deepEqual(professionalReviewOptions(true,host,"?nativeCanvas=0"),{...owner,native:false});
 assert.deepEqual(professionalReviewOptions(true,host,"?nativeCompare=open"),{...owner,compareOpen:true});
 assert.deepEqual(professionalReviewOptions(true,"localhost","?professional=1&nativeCanvas=1&nativeInteraction=1"),{...owner,compareOpen:true,nativeInteractive:true});
 assert.deepEqual(professionalReviewOptions(true,host,"?professional=1&nativeCanvas=1&nativeCompare=closed"),owner);
});


test("one compact timeframe toolbar retains extended selections without granting terminal eligibility",async()=>{
 const {quickWorkspaceTimeframes,isTerminalTimeframe}=await import("../src/domain/chart-timeframe-preferences.ts");
 const {WORKSPACE_INTERVALS}=await import("../src/domain/chart-workspace.ts");
 for(const tf of WORKSPACE_INTERVALS){
   const quick=quickWorkspaceTimeframes(["1h","5m","15m"],tf,3);
   assert.ok(quick.includes(tf));
   assert.ok(quick.length<=3);
   assert.equal(new Set(quick).size,quick.length);
   if(!isTerminalTimeframe(tf)){
     assert.deepEqual(quick,["5m","15m",tf]);
     assert.deepEqual(quickWorkspaceTimeframes([],tf),[tf]);
     assert.deepEqual(quickWorkspaceTimeframes(["5m"],tf,1),[tf]);
     assert.equal(quick.filter(x=>!isTerminalTimeframe(x)).length,1);
   }
 }
 const {readFileSync}=await import("node:fs");
 const research=readFileSync("src/components/charts/veto-extended-timeframe-research.tsx","utf8");
 assert.match(research,/<VetoProfessionalTimeframes ru=\{ru\} interval=\{interval\} onChange=\{onTerminalInterval\} onResearch=\{onInterval\}/);
 assert.match(research,/data-research-trade-authorized="false"/);
 assert.match(research,/data-vcp-research-replay-start/);
});


test("comparison bars require aligned finite OHLCV and independent panes navigate their own history",async()=>{
 const {canReadWorkspaceCandle}=await import("../src/domain/chart-workspace.ts");
 const good=bar(0,100,101,99,102);
 const at=good.closeTime+1;
 assert.equal(canReadWorkspaceCandle(good,"5m",at),true);
 for(const bad of [
   {...good,openTime:good.openTime+1,closeTime:good.closeTime+1},
   {...good,close:NaN},{...good,high:98},{...good,low:103},
   {...good,volume:-1},{...good,trades:1.5}
 ])assert.equal(canReadWorkspaceCandle(bad,"5m",at+10),false);
 assert.equal(canReadWorkspaceCandle(good,"5m",good.closeTime),false);
 const {readFileSync}=await import("node:fs");
 const source=readFileSync("src/components/charts/veto-chart-workspace.tsx","utf8");
 assert.match(source,/Malformed closed comparison candle/);
 assert.match(source,/Duplicate or unordered comparison candle/);
 assert.match(source,/if\(linked\)onJump\(time\)/);
 assert.match(source,/else \{setCursor\(time\);onChange\(\{\.\.\.pane,end:time\}\);\}/);
 assert.match(source,/visible\[index\] \?\? \(\(linked\?sharedCursor:cursor\)===null\?visible.at\(-1\):undefined\)/);
});


test("cross-timeframe historical jumps never expose a later primary candle close",async()=>{
 const {workspaceClosedAtOrBefore}=await import("../src/domain/chart-workspace.ts");
 const rows=[bar(0,100,101),bar(1,101,102),bar(2,102,103)];
 assert.equal(workspaceClosedAtOrBefore(rows,rows[0].openTime),-1);
 assert.equal(workspaceClosedAtOrBefore(rows,rows[0].closeTime),0);
 assert.equal(workspaceClosedAtOrBefore(rows,rows[1].openTime),0);
 assert.equal(workspaceClosedAtOrBefore(rows,rows[1].closeTime-1),0);
 assert.equal(workspaceClosedAtOrBefore(rows,rows[1].closeTime),1);
 assert.equal(workspaceClosedAtOrBefore(rows,rows[2].closeTime),2);
 assert.equal(workspaceClosedAtOrBefore(rows,rows[2].closeTime+1),-1);
 assert.equal(workspaceClosedAtOrBefore(rows,NaN),-1);
 assert.equal(workspaceClosedAtOrBefore([],rows[1].closeTime),-1);
});


test("extended research uses the terminal native renderer and study catalog without execution authority",async()=>{
 const {readFileSync}=await import("node:fs");
 const source=readFileSync("src/components/charts/veto-extended-timeframe-research.tsx","utf8");
 assert.match(source,/lazy\(\(\)=>import\("\.\/veto-terminal-native-preview"\)\)/);
 assert.match(source,/renderer==="canvas"&&evidence\?<VetoChartsErrorBoundary/);
 assert.match(source,/<NativeChart onRendererError=\{restoreSvg\} result=\{evidence.result\} objects=\{objects\} registry=\{evidence.objects\} context=\{evidence.context\}/);
 assert.match(source,/<VetoChartStudies studies=\{studies\} onChange=\{next=>onPresentation\(\{studies:next\}\)\}/);
 assert.match(source,/studies=\{studies\} drawings=\{drawings\}/);
 assert.match(source,/canEditDrawings=\{canEdit\} canAddDrawing=\{canAdd\}/);
 assert.match(source,/planPrices=\{null\} helixMarker=\{null\}/);
 assert.match(source,/scenario=\{null\} replaying=\{!!replay\}/);
 assert.match(source,/data-research-trade-authorized="false"/);
});


test("first visit inherits presentation but never historical or execution state",async()=>{
 const {inheritedChartPresentation}=await import("../src/domain/veto-charts-v60-display.ts");
 const source={mode:"scenarios",layers:["levels","ema"],studies:[{id:"ema",period:21,color:"#F5F5F6",dashed:false}],selectedId:"other-evidence",viewport:{count:42,endTime:100},scenario:"not transferable"};
 const result=inheritedChartPresentation(source);
 assert.deepEqual(result,{mode:"intelligence",layers:source.layers,studies:source.studies,selectedId:null});
 assert.notEqual(result.layers,source.layers);
 assert.notEqual(result.studies,source.studies);
 assert.notEqual(result.studies[0],source.studies[0]);
 assert.equal(inheritedChartPresentation({...source,mode:"forensic"}).mode,"forensic");
 assert.equal(inheritedChartPresentation({...source,mode:"clean"}).mode,"clean");
 const {readFileSync}=await import("node:fs");
 const terminal=readFileSync("src/components/charts/veto-charts-experience.tsx","utf8");
 assert.match(terminal,/old\[targetKey\]\?old:/);
 assert.match(terminal,/professionalPreview && WORKSPACE_INTERVALS.includes/);
 assert.match(terminal,/presentation=\{extendedView\}/);
});


test("research viewport preferences restore zoom but never a historical cursor",async()=>{
 const {researchViewportPreference}=await import("../src/domain/chart-viewport.ts");
 assert.deepEqual(researchViewportPreference({count:42,endTime:1800000000000,futureBars:10}),{count:42,endTime:null,futureBars:10});
 assert.deepEqual(researchViewportPreference({count:2,endTime:1,futureBars:99}),{count:20,endTime:null,futureBars:12});
 assert.deepEqual(researchViewportPreference({count:999,endTime:1,futureBars:99}),{count:240,endTime:null,futureBars:48});
 assert.deepEqual(researchViewportPreference({count:NaN,endTime:1,futureBars:NaN}),{count:84,endTime:null,futureBars:0});
 const {readFileSync}=await import("node:fs");
 const research=readFileSync("src/components/charts/veto-extended-timeframe-research.tsx","utf8");
 // Ordinary professional research must use SVG; the explicit renderer lab retains the preference.
 assert.match(research,/const renderer=professionalShell&&!rendererLab\?"svg":presentation\.researchRenderer\?\?"svg"/);
 assert.match(research,/\{(\(!professionalShell\|\|rendererLab\))&&<div[^>]*role="group"[^>]*aria-label=\{ru\?"Движок графика":"Chart renderer"\}/);
 assert.match(research,/if\(replay\)return;\s*const preference=researchViewportPreference/);
 assert.match(research,/onPresentation\(\{viewport:preference\}\)/);
 const terminal=readFileSync("src/components/charts/veto-charts-experience.tsx","utf8");
 assert.match(terminal,/v.researchRenderer==="svg"\|\|v.researchRenderer==="canvas"/);
});


test("extended drawing storage preserves exact market, interval and observed anchors without altering legacy ledger",async()=>{
 const {createResearchDrawing,validResearchDrawingStore,isManualChartDrawing,researchDrawingStorageKey}=await import("../src/domain/chart-drawings.ts");
 const time=1800000000000-1;
 const drawing=createResearchDrawing("BTC","30m","horizontal",[{time,price:100}],"example",new Set([time]));
 assert.ok(drawing);
 assert.equal(isManualChartDrawing(drawing),false);
 assert.equal(validResearchDrawingStore([drawing],"BTC","30m"),true);
 assert.equal(validResearchDrawingStore([drawing],"ETH","30m"),false);
 assert.equal(validResearchDrawingStore([drawing],"BTC","2h"),false);
 assert.equal(validResearchDrawingStore([drawing,drawing],"BTC","30m"),false);
 assert.equal(createResearchDrawing("BTC","30m","horizontal",[{time,price:100}],"example",new Set()),null);
 assert.equal(createResearchDrawing("BTC","4h","horizontal",[{time,price:100}],"example",new Set([time])),null);
 assert.equal(createResearchDrawing("BTC","30m","trendline",[{time,price:100},{time,price:101}],"example",new Set([time])),null);
 assert.notEqual(researchDrawingStorageKey("BTC","30m"),researchDrawingStorageKey("BINANCE:SPOT:BTCUSDT","30m"));
 const {readFileSync}=await import("node:fs");
 const source=readFileSync("src/components/charts/veto-extended-timeframe-research.tsx","utf8");
 assert.match(source,/const canEdit=!!evidence&&!replay&&drawingStore.ready/);
 assert.match(source,/const drawings=replay\?\[\]:drawingStore.history.present/);
 const ledger=readFileSync("src/components/charts/veto-chart-research-drawings.ts","utf8");
 assert.match(source,/import \{useResearchDrawings\} from "\.\/veto-chart-research-drawings"/);
 assert.match(ledger,/localStorage.getItem\(key\)!==previous.raw/);
 assert.match(ledger,/validResearchDrawingStore\(next.present,symbol,interval\)/);
 assert.match(ledger,/localStorage.getItem\(key\)!==raw/);
 assert.match(ledger,/window.dispatchEvent\(new CustomEvent\(SYNC_EVENT,\{detail:key\}\)\)/);
});


test("extended research fallback retains the shared workspace and returns to SVG",async()=>{
 const {readFileSync}=await import("node:fs");
 const source=readFileSync("src/components/charts/veto-extended-timeframe-research.tsx","utf8");
 assert.match(source,/const restoreSvg=\(\)=>\{setRendererFailed\(true\);onPresentation\(\{researchRenderer:"svg"\}\);\}/);
 assert.match(source,/data-vcp-research-renderer-fallback/);
 assert.match(source,/<VetoChartsErrorBoundary key="research-native" ru=\{ru\} onRendererError=\{restoreSvg\}>/);
 assert.match(source,/<NativeChart onRendererError=\{restoreSvg\}/);
 assert.match(source,/<\/Suspense><\/VetoChartsErrorBoundary>:<VetoChartsCanvas/);
});


test("extended intervals share terminal shell and preserve verified market isolation",async()=>{
 const {readFileSync}=await import("node:fs");
 const source=readFileSync("src/components/charts/veto-charts-experience.tsx","utf8");
 assert.match(source,/const researchActive=professionalPreview&&extendedResearch!==null/);
 assert.match(source,/data-vcp-active-interval=\{extendedResearch\?\?interval\}/);
 assert.match(source,/\{researchActive\?researchContent:<>/);
 assert.match(source,/data-vcp-unified-research/);
 assert.match(source,/<VetoMarketPicker[^\n]*onSelect=\{chooseExtendedMarket\}/);
 const start=source.indexOf("function chooseExtendedMarket("),end=source.indexOf("const researchContent=",start);
 const choose=source.slice(start,end);
 assert.match(choose,/resolveVerifiedSelectedMarket\(next,markets,perpOk,spotOk,binanceSpotOk,binanceUsdmOk\)/);
 assert.match(choose,/const target=next\+":"\+extendedResearch/);
 assert.match(choose,/old\[target\]\?old:/);
 assert.match(choose,/chooseMarket\(next,interval\)/);
 assert.doesNotMatch(choose,/setExtendedResearch\(null\)/);
 assert.match(source,/key=\{symbol\+":"\+extendedResearch\}/);
 assert.match(source,/researchRenderer:extendedView\?\.researchRenderer\?\?\(nativePrimaryRequested\?"canvas":"svg"\)/);
 assert.match(source,/setReplay\(null\);setSelectedScenario\(null\);setHistoricalAskSeed\(null\);setWorkspaceCursorState\(null\)/);
 assert.doesNotMatch(source,/if\(professionalPreview&&extendedResearch&&extendedView&&extendedKey\)\{\s*return/);
});


test("shared layer switches retain presentation and retire hidden object selections",async()=>{
 const {V60_LAYER_OPTIONS,toggleV60Layer}=await import("../src/domain/veto-charts-v60-display.ts");
 const source={mode:"intelligence",layers:["levels","structure"],selectedId:"selected-zone"};
 assert.equal(new Set(V60_LAYER_OPTIONS.map(o=>o.id)).size,6);
 assert.deepEqual(toggleV60Layer(source,"levels","levels",null),{mode:"intelligence",layers:["structure"],selectedId:null});
 assert.deepEqual(toggleV60Layer(source,"ema","levels",null),{mode:"intelligence",layers:["levels","structure","ema"],selectedId:"selected-zone"});
 assert.equal(toggleV60Layer(source,"fibonacci","levels","fib").selectedId,"fib");
 assert.equal(toggleV60Layer(source,"fibonacci","levels",null).selectedId,"selected-zone");
 assert.deepEqual(toggleV60Layer({mode:"clean",layers:[],selectedId:null},"pivots",null,null),{mode:"intelligence",layers:["pivots"],selectedId:null});
 assert.deepEqual(source.layers,["levels","structure"]);
 const {readFileSync}=await import("node:fs");
 for(const path of ["src/components/charts/veto-charts-experience.tsx","src/components/charts/veto-extended-timeframe-research.tsx"]){
   const text=readFileSync(path,"utf8");
   assert.match(text,/V60_LAYER_OPTIONS.map/);
   assert.match(text,/toggleV60Layer\(/);
 }
});


test("extended viewport never discloses current evidence or metrics during historical pan",async()=>{
 const {readFileSync}=await import("node:fs");
 const source=readFileSync("src/components/charts/veto-extended-timeframe-research.tsx","utf8");
 assert.match(source,/const visibleClose=evidence\?chartWindow\(evidence.result.rows,viewport\).rows.at\(-1\)\?\.closeTime\?\?null:null/);
 assert.match(source,/const focusedReceipt=evidence&&selected\?chartTechnicalEvidenceReceipt/);
 assert.match(source,/\{\(!unifiedSections\|\|section==="intelligence"\)&&focused&&focusedReceipt&&<aside/);
 assert.match(source,/\{focused&&focusedReceipt&&<aside|\)\&\&focused&&focusedReceipt&&<aside/);
 assert.match(source,/visibleClose,trusted:verified/);
 assert.match(source,/\{evidence&&visibleClose===evidence.result.lastCloseTime&&<div/);
 assert.match(source,/setReplay\(null\);setSelected\(null\);setViewport\(researchViewportPreference\(presentation.viewport\)\)/);
});


test("research multi-timeframe comparison is bounded, source scoped and never a trade confirmation",async()=>{
 const {researchTimeframeRelation}=await import("../src/domain/chart-renderer-evidence.ts");
 assert.equal(researchTimeframeRelation({direction:"UP"},{direction:"UP"}),"ALIGNED");
 assert.equal(researchTimeframeRelation({direction:"DOWN"},{direction:"DOWN"}),"ALIGNED");
 assert.equal(researchTimeframeRelation({direction:"UP"},{direction:"DOWN"}),"CONFLICT");
 assert.equal(researchTimeframeRelation({direction:"RANGE"},{direction:"RANGE"}),"MIXED");
 assert.equal(researchTimeframeRelation({direction:"RANGE"},{direction:"UP"}),"MIXED");
 assert.equal(researchTimeframeRelation({direction:null},{direction:"UP"}),"UNAVAILABLE");
 assert.equal(researchTimeframeRelation({direction:"UP"},null),"UNAVAILABLE");
 const {readFileSync}=await import("node:fs");
 const cockpit=readFileSync("src/components/charts/veto-research-cockpit.tsx","utf8");
 const mtf=readFileSync("src/components/charts/veto-research-mtf.tsx","utf8");
 assert.match(cockpit,/open&&observation&&!replaying&&<VetoResearchMtf/);
 assert.match(mtf,/key=\{JSON.stringify\(\[props.symbol,venue,interval,active\]\)\}/);
 assert.match(mtf,/useComparisonCandles\(symbol,compare,true,96\)/);
 assert.match(mtf,/isChartSourceFetchRecent/);
 assert.match(mtf,/isChartCloseCurrent/);
 assert.match(mtf,/nativeCandleSpan\(venue,tf\)!==null/);
 assert.match(mtf,/data-trade-authorized="false"/);
});


test("research Cockpit uses the canonical why-WAIT proof checklist, not a second decision engine",async()=>{
 const {buildV196DecisionReadout}=await import("../src/domain/veto-charts-v196-decision-readout.ts");
 const boundary={state:"CONDITIONAL",trigger:110,confirmation:"TWO_FUTURE_CONSECUTIVE_CLOSES"};
 const ready=buildV196DecisionReadout({state:"READY",reason:"CURRENT_CLOSED_CANDLES",above:boundary,below:null},false);
 assert.equal(ready.admitsTrade,false);
 assert.equal(ready.checks.find(c=>c.id==="confirmation").status,"pending");
 for(const reason of ["REPLAY","HISTORICAL_PAN","SOURCE_NOT_READY"]){
   const data=buildV196DecisionReadout({state:"WITHHELD",reason,above:boundary,below:null},true);
   assert.equal(data.checks.find(c=>c.id==="closed_slice").status,"withheld");
   assert.equal(data.checks.find(c=>c.id==="boundary").status,"withheld");
   assert.equal(data.admitsTrade,false);
 }
 const {readFileSync}=await import("node:fs");
 const source=readFileSync("src/components/charts/veto-research-cockpit.tsx","utf8");
 assert.match(source,/const decision=buildV196DecisionReadout/);
 assert.match(source,/data-research-decision-checks/);
 assert.match(source,/const ready=model.state==="OBSERVATION"/);
});


test("conditional challenge distinguishes opposed and range structure without granting execution",async()=>{
 const {challengeStructure,challengeConditionalHypothesis}=await import("../src/domain/chart-conditional-challenge.ts");
 const input={trusted:true,replaying:false,direction:"UP",hypothesis:"ABOVE",trigger:110,invalidation:90,close:100};
 assert.equal(challengeConditionalHypothesis(input).state,"CONDITIONAL");
 assert.equal(challengeConditionalHypothesis(input).structure,"CONSISTENT");
 assert.equal(challengeConditionalHypothesis({...input,direction:"DOWN"}).structure,"OPPOSED");
 assert.equal(challengeConditionalHypothesis({...input,direction:"RANGE"}).structure,"RANGE");
 assert.equal(challengeConditionalHypothesis({...input,direction:null}).structure,"UNAVAILABLE");
 assert.equal(challengeConditionalHypothesis({...input,trigger:99}).state,"INCOMPLETE");
 assert.equal(challengeConditionalHypothesis({...input,invalidation:105}).opposingBoundary,false);
 assert.equal(challengeConditionalHypothesis({...input,invalidation:null}).state,"INCOMPLETE");
 assert.equal(challengeConditionalHypothesis({...input,close:NaN}).state,"WITHHELD");
 assert.equal(challengeConditionalHypothesis({...input,replaying:true}).state,"WITHHELD");
 assert.equal(challengeConditionalHypothesis({...input,trusted:false}).state,"WITHHELD");
 const down=challengeConditionalHypothesis({...input,hypothesis:"BELOW",trigger:90,invalidation:110,direction:"DOWN"});
 assert.equal(down.state,"CONDITIONAL");
 assert.equal(down.structure,"CONSISTENT");
 assert.equal(down.tradeAuthorized,false);
 assert.equal(challengeStructure("UP","BELOW"),"OPPOSED");
 const {readFileSync}=await import("node:fs");
 const read=p=>readFileSync(p,"utf8");
 assert.match(read("src/components/charts/veto-research-cockpit.tsx"),/challengeConditionalHypothesis\(/);
 assert.match(read("src/components/charts/veto-research-mtf.tsx"),/challengeStructure\(observation.direction,side\)/);
 assert.match(read("src/components/charts/veto-charts-v137-chart-decision-hud.tsx"),/chartTechnicalEvidenceReceipt\(\{\.\.\.receiptInput,selectedId:s.evidenceObjectId\}\)/);
});


test("professional research risk budget caps hypothetical buying power and never admits trades",async()=>{
 const {chartPositionNotionalCap,tradeRiskBudgetPreview,tradeRiskPreview,reviewChartPositionDraft}=await import("../src/domain/veto-trade-risk-preview.ts");
 const base={side:"LONG",entry:100,stop:99.9,accountEquityUsd:10000,riskBudgetPct:1};
 const spot=chartPositionNotionalCap(10000,false);
 assert.equal(spot,10000);
 assert.equal(chartPositionNotionalCap(10000,true),null);
 assert.equal(chartPositionNotionalCap(10000,true,126),null);
 assert.equal(chartPositionNotionalCap(10000,true,2),20000);
 const budget=tradeRiskBudgetPreview({...base,maxNotionalUsd:spot,estimatedRoundTripCostPct:0.2});
 assert.equal(budget.hypotheticalNotionalCeilingUsd,10000);
 assert.equal(budget.authorizesTrade,false);
 const preview=tradeRiskPreview({side:"LONG",entry:100,stop:99.9,positionUsd:10000,accountEquityUsd:10000,maxAccountRiskPct:1,estimatedRoundTripCostPct:0.2});
 const good=reviewChartPositionDraft({ready:true,preview,buyingPowerCap:spot});
 assert.equal(good.state,"MODEL_REVIEW_ONLY");
 assert.equal(good.firewallAdmission,"NOT_REQUESTED");
 assert.equal(good.tradeAuthorized,false);
 assert.equal(good.execution,"DISABLED");
 assert.ok(reviewChartPositionDraft({ready:false,preview,buyingPowerCap:spot}).reasons.includes("SOURCE_UNAVAILABLE"));
 assert.ok(reviewChartPositionDraft({ready:true,preview,buyingPowerCap:100}).reasons.includes("BUYING_POWER_EXCEEDED"));
 assert.ok(reviewChartPositionDraft({ready:true,preview,buyingPowerCap:null}).reasons.includes("BUYING_POWER_UNKNOWN"));
 const {readFileSync}=await import("node:fs");
 const read=p=>readFileSync(p,"utf8");
 const ui=read("src/components/charts/veto-charts-v138-risk-budget.tsx");
 assert.match(ui,/marketKind==="spot"&&side==="BELOW"/);
 assert.match(ui,/marketKind==="perp"&&<label/);
 assert.match(ui,/data-firewall-admission=\{review.firewallAdmission\}/);
 assert.match(ui,/data-trade-authorized="false"/);
 assert.match(ui,/maxNotionalUsd:cap/);
 assert.match(read("src/components/charts/veto-research-cockpit.tsx"),/sourceReady=\{ready&&cases.length===2\}/);
 assert.match(read("src/components/charts/veto-charts-v137-chart-decision-hud.tsx"),/riskBoundary\(data.above\)/);
});


test("professional secondary viewport restores exact zoom and caps time at a shared closed cutoff",async()=>{
 const {readChartWorkspace,workspacePaneViewport,updateWorkspacePaneViewport,workspacePaneWindow,alignWorkspaceComparison}=await import("../src/domain/chart-workspace.ts");
 const pane={market:"BTC",interval:"1h"};
 const next=updateWorkspacePaneViewport(pane,{count:57,endTime:7199999,futureBars:8});
 assert.equal(next.viewCount,57);assert.equal(next.end,7199999);assert.equal(next.futureBars,0);
 const restored=readChartWorkspace({size:2,layouts:{2:[next]}});
 assert.deepEqual(workspacePaneViewport(restored.layouts[2][0],3599999),{count:57,endTime:3599999,futureBars:0});
 assert.equal(updateWorkspacePaneViewport(pane,{count:NaN,endTime:3600000}).end,undefined);
 const reset=alignWorkspaceComparison(restored,{kind:"RANGE",bars:60});
 assert.equal(workspacePaneViewport(reset.layouts[2][0],null).count,60);
});


test("shared SVG workspace height avoids browser globals during render and observes width-only Fold changes",async()=>{
 const {readFileSync}=await import("node:fs");
 const source=readFileSync("src/components/charts/veto-charts-canvas.tsx","utf8");
 assert.match(source,/const \[layoutViewportWidth, setLayoutViewportWidth\] = useState\(1000\)/);
 assert.match(source,/setLayoutViewportWidth\(sample\.width\)/);
 assert.match(source,/stableChartViewport\(normalViewportRef\.current,window\.innerWidth,window\.innerHeight/);
 assert.match(source,/setFocusViewportHeight\(sample\.height\)/);
 assert.match(source,/window\.addEventListener\("resize", resize\)/);
 assert.match(source,/workspaceCompact&&layoutViewportWidth>=600\?2:1/);
 assert.doesNotMatch(source,/workspaceCompact&&window\.innerWidth>=600\?2:1/);
});


test("professional research shares asset and timeframe overlay ownership without enabling trading",async()=>{
 const {readFileSync}=await import("node:fs");
 const read=path=>readFileSync(path,"utf8");
 const experience=read("src/components/charts/veto-charts-experience.tsx");
 const research=read("src/components/charts/veto-extended-timeframe-research.tsx");
 const css=read("src/components/charts/veto-chart-design-recovery.css");
 assert.match(experience,/onSelect=\{chooseExtendedMarket\}.*controlledOpen:assetOpen,onOpenChange:setAssetOpen/);
 assert.match(experience,/professionalShell=\{designRecovery\}.*timeframeOpen,onTimeframeOpenChange:setTimeframeOpen,showPriceGrid,showTimeGrid/);
 assert.match(research,/controlledOpen:timeframeOpen,onOpenChange:onTimeframeOpenChange/);
 assert.match(research,/showPriceGrid=\{showPriceGrid\} showTimeGrid=\{showTimeGrid\}/);
 assert.match(research,/data-research-trade-authorized="false"/);
 assert.match(css,/data-vcd-research-controls="true"/);
});

test("research settings share overlay state and remain outside the chart layout flow",async()=>{
 const {readFileSync}=await import("node:fs");
 const experience=readFileSync("src/components/charts/veto-charts-experience.tsx","utf8");
 const research=readFileSync("src/components/charts/veto-extended-timeframe-research.tsx","utf8");
 assert.match(experience,/settingsOpen:toolsExpanded,onSettingsOpenChange:setToolsExpanded,onPriceGridChange:setShowPriceGrid,onTimeGridChange:setShowTimeGrid/);
 assert.match(experience,/if\(designRecovery&&extendedResearch&&toolsExpanded\)return/);
 assert.match(research,/dialog\.showModal\(\)/);
 assert.match(research,/if\(dialog\.open\)dialog\.close\(\);document\.body\.style\.overflow=before/);
 assert.match(research,/<dialog ref=\{settingsDialog\}/);
 assert.match(research,/onCancel=\{event=>\{event\.preventDefault\(\);closeSettings\(\);\}\}/);
 assert.match(research,/modalSettings&&tool!=="cursor"\)closeSettings\(\)/);
 assert.match(research,/data-research-trade-authorized="false"/);
});


test("selecting the current timeframe does not restart the research session",async()=>{
 const {readFileSync}=await import("node:fs");
 const timeframe=readFileSync("src/components/charts/veto-professional-timeframes.tsx","utf8");
 const experience=readFileSync("src/components/charts/veto-charts-experience.tsx","utf8");
 assert.match(timeframe,/if\(value!==interval\)\{if\(isTerminalTimeframe\(value\)\)onChange\(value\);else onResearch\?\.\(value\);\}/);
 assert.match(timeframe,/if\(fromMenu\)trigger\.current\?\.focus/);
 assert.match(experience,/tf===extendedResearch\|\|isTerminalTimeframe\(tf\)/);
});


test("decision cockpit routes evidence to visible Intelligence and preserves active observation",async()=>{
 const {readFileSync}=await import("node:fs");
 const experience=readFileSync("src/components/charts/veto-charts-experience.tsx","utf8");
 const cockpit=readFileSync("src/components/charts/veto-decision-cockpit.tsx","utf8");
 assert.match(experience,/setDesignSection\("intelligence"\);setDesignDesktop\("intelligence"\);setDesignSize\("half"\);setToolsExpanded\(false\)/);
 assert.match(cockpit,/data-cockpit-horizon[^>]*>.*item\.horizonBars/);
 assert.match(cockpit,/aria-pressed=\{currentTrack\?\.scenario\.id===item\.id\}/);
 assert.match(cockpit,/if\(currentTrack\?\.scenario\.id===item\.id\)\{onTrackOpened\?\.\(\);return;\}/);
 assert.match(cockpit,/data-trade-authorized="false"/);
});


test("Decision Cockpit Watch setup reuses exact-slice admission without replacing local tracking",async()=>{
 const {readFileSync}=await import("node:fs");
 const experience=readFileSync("src/components/charts/veto-charts-experience.tsx","utf8");
 const cockpit=readFileSync("src/components/charts/veto-decision-cockpit.tsx","utf8");
 assert.match(experience,/const followDecisionScenario = \(candidate: ChartScenario\) => \{\s*if\(replaying\|\|!ready\|\|candidate.state!=="CONDITIONAL"\|\|candidate.contextKey!==chartSliceKey\(context\)\)return;/);
 assert.match(experience,/onFollowScenario=\{followDecisionScenario\}/);
 assert.match(experience,/onWatch=\{followDecisionScenario\}/);
 assert.match(experience,/designActive&&ready&&!replaying\?\{onWatch:followDecisionScenario,onTrackOpened:\(\)=>setDecisionChapter\("watch"\)\}/);
 assert.match(cockpit,/recoveryLayout&&onWatch&&!context.replaying&&<button type="button" data-cockpit-watch-setup/);
 assert.match(cockpit,/data-trade-authorized="false"/);
});


test("embedded Challenge exposes actual status and risk requires verified current evidence",async()=>{
 const {readFileSync}=await import("node:fs");
 const source=readFileSync("src/components/charts/veto-charts-v137-chart-decision-hud.tsx","utf8");
 assert.match(source,/candidate.id===nearest.id&&candidate.contextKey===nearest.contextKey/);
 assert.match(source,/a\?\.state==="VERIFIED"&&b\?\.state==="VERIFIED"/);
 assert.match(source,/trusted:triggerReceipt\?\.state==="VERIFIED"/);
 assert.match(source,/invalidation:opposingReceipt\?\.state==="VERIFIED"/);
 assert.match(source,/data-vcd-challenge-status=\{challenge\?\.state\?\?"WITHHELD"\}/);
 assert.match(source,/className="vcd-challenge-heading"/);
});


test("Binance LIVE uses exact instrument identity and independent event freshness",async()=>{
 const {readFileSync}=await import("node:fs");
 const flow=readFileSync("src/components/charts/veto-charts-cex-flow.tsx","utf8");
 const stream=readFileSync("src/data/market/veto-multivenue-market-stream.ts","utf8");
 const experience=readFileSync("src/components/charts/veto-charts-experience.tsx","utf8");
 assert.match(flow,/market.quote===candidate.quote&&market.binanceSymbol===candidate.exchangeSymbol&&market.coin===expected\+candidate.exchangeSymbol/);
 assert.match(flow,/liveMarketStampCurrent\(state.tradesAt,now\)/);
 assert.match(flow,/liveMarketStampCurrent\(state.bookAt,now\)/);
 assert.match(flow,/state.trades\[0\]\?\.symbol===feed.symbol/);
 assert.match(flow,/state.book\?\.symbol===feed.symbol/);
 assert.match(flow,/tradesCurrent=\{tradesCurrent\} bookCurrent=\{bookCurrent\}/);
 assert.match(stream,/active&&liveMarketStampCurrent\(bookAt,now\)/);
 assert.match(stream,/active&&liveMarketStampCurrent\(tradesAt,now\)/);
 assert.match(experience,/data-cex-flow-unavailable/);
});


test("Replay validates the exact cursor and Memory does not expose future records",async()=>{
 const {readFileSync}=await import("node:fs");
 const experience=readFileSync("src/components/charts/veto-charts-experience.tsx","utf8");
 const panel=readFileSync("src/components/charts/veto-charts-context-panel.tsx","utf8");
 assert.match(experience,/candidate\.cursor!==index\|\|candidate\.candles\.at\(-1\)\?\.closeTime!==rows\[index\]\?\.closeTime/);
 assert.match(panel,/record\.symbol===context\.symbol&&record\.interval===context\.interval/);
 assert.match(panel,/if\(context\.replaying\)return sameScope&&record\.capturedAt<=context\.asOf&&record\.lastClosedAt<context\.asOf/);
 assert.match(panel,/localStorage\.getItem\(MEMORY_KEY\)!==memoryRaw\.current/);
 assert.match(panel,/!context\.replaying&&<Suspense fallback=\{<p className="v10-note" role="status">/);
 assert.match(panel,/scopedMemory\.map/);
 assert.match(panel,/disabled=\{storage !== "ready"\|\|context\.replaying\}/);
});


test("SVG plot coalesces ResizeObserver updates and avoids duplicate hover renders",async()=>{
 const {readFileSync}=await import("node:fs");
 const source=readFileSync("src/components/charts/veto-charts-canvas.tsx","utf8");
 assert.match(source,/setHover\(previous=>previous\?\.index===next\?\.index&&previous\?\.price===next\?\.price\?previous:next\)/);
 assert.match(source,/pendingWidth=w;\s*if\(frame!==null\)return;/);
 assert.match(source,/setWidth\(previous=>previous===pendingWidth\?previous:pendingWidth\)/);
 assert.match(source,/observer.disconnect\(\);if\(frame!==null\)window.cancelAnimationFrame\(frame\)/);
});


test("professional auxiliary motion is short, opacity-only and respects reduced motion",async()=>{
 const {readFileSync}=await import("node:fs");
 const css=readFileSync("src/components/charts/veto-chart-design-recovery.css","utf8").split("/* Master 12: brief entry feedback")[1];
 assert.ok(css);
 assert.match(css,/@keyframes vcd-surface-enter\{from\{opacity:\.65\}to\{opacity:1\}\}/);
 assert.match(css,/animation:vcd-surface-enter 150ms ease-out/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)[\s\S]*animation:none;transition:none/);
 // Stop at declaration boundaries, including final declarations without a semicolon.
 assert.doesNotMatch(css,/transition:[^;{}]*(height|width|transform|all)\b/);
 assert.match(css,/\.vcd-rail-tools:not\(\[hidden\]\)/);
});


test("professional Settings retains explicit actions when layout or export is unavailable",async()=>{
 const {readFileSync}=await import("node:fs");
 const source=readFileSync("src/components/charts/veto-charts-experience.tsx","utf8");
 assert.match(source,/designActive&&toolsExpanded&&replay&&<div[^>]+data-vcd-settings-page="layout"/);
 assert.match(source,/setToolsExpanded\(false\);returnToCurrent\(\);/);
 assert.match(source,/designActive&&toolsExpanded&&nativePrimaryActive&&<div[^>]+data-vcd-settings-page="export"/);
 assert.match(source,/setNativePrimaryRequested\(false\);\}\}>\{ru\?"Переключить на SVG"/);
 assert.match(source,/aria-controls="vcd-drawing-rail-tools" aria-expanded=\{railExpanded\}/);
 assert.match(source,/id="vcd-drawing-rail-tools" className="vcd-rail-tools" hidden=\{!railExpanded\}/);
});


test("final interaction keeps decision authority, embedded market readout and live freshness explicit",async()=>{
 const {readFileSync}=await import("node:fs");
 const read=name=>readFileSync("src/components/charts/"+name+".tsx","utf8");
 const hud=read("veto-charts-v137-chart-decision-hud"), intelligence=read("veto-terminal-v18");
 const flow=read("veto-charts-cex-flow"), live=read("veto-live-market-strip"), futures=read("veto-binance-futures-context");
 assert.match(hud,/!embedded&&<strong>WAIT<\/strong>/);
 assert.match(hud,/embedded&&!primary&&!secondary/);
 assert.match(hud,/Допуск к торговле не установлен/);
 assert.match(intelligence,/className="v19-brief-primary" hidden=\{embedded\}/);
 assert.match(intelligence,/!embedded\|\|contextVisible/);
 assert.match(flow,/state\.book\.observedAt===state\.bookAt/);
 assert.match(flow,/state\.trades\.filter\(t=>t\.symbol===feed\.symbol&&liveMarketStampCurrent\(t\.time,now\)\)/);
 assert.match(flow,/cvdStatus==="OBSERVED"&&cvdDelta!==null/);
 assert.match(live,/!current\?"PAUSED":live\?"LIVE"/);
 assert.match(live,/Displayed orders are not future executions\. Not a trading signal\./);
 assert.match(futures,/active && data\?\.instrumentId === symbol/);
});


test("premium visual density preserves evidence geometry and limits comparison research to the active pane",async()=>{
 const {readFileSync}=await import("node:fs");
 const read=name=>readFileSync("src/components/charts/"+name,"utf8");
 const canvas=read("veto-charts-canvas.tsx"),workspace=read("veto-chart-workspace.tsx"),css=read("veto-chart-design-recovery.css");
 const priority=readFileSync("src/domain/chart-visual-priority.ts","utf8");
 assert.match(priority,/const budget=density==="dense"\?3:density==="detail"\?9:5/);
 assert.match(canvas,/return chartVisualPriority\(plottedObjects.map/);
 assert.match(canvas,/evidenceGeometryInView\(shape,view\)/);
 assert.match(canvas,/data-vcd-evidence-density=\{recoveryLayout\?evidenceDensity:undefined\}/);
 assert.match(canvas,/return plottedObjects\.map\(\(object\)/);
 assert.match(canvas,/y1=\{g\.y\(object\.price\)\}/);
 assert.match(canvas,/selectedId!==item\.id&&\(selectedId!==null\|\|!recoveryEvidencePriority\.primary\.has\(item\.id\)\)/);
 assert.match(workspace,/miniResearch&&activePane===paneIndex/);
 assert.match(workspace,/hidden=\{reviewLayout&&activePane!==paneIndex\} data-comparison-relative/);
 assert.match(workspace,/hidden=\{reviewLayout&&activePane!==paneIndex\} data-comparison-analysis/);
 assert.match(css,/\[data-vcd-pane-research\]\[hidden\]\{display:none!important\}/);
});


test("premium catalog separates verified coverage from filtered pages and mobile Lens owns its visible host",async()=>{
 const {readFileSync}=await import("node:fs");
 const read=name=>readFileSync("src/components/charts/"+name,"utf8");
 const picker=read("veto-market-picker.tsx"),shell=read("veto-charts-experience.tsx"),timeframes=read("veto-professional-timeframes.tsx"),css=read("veto-chart-design-recovery.css");
 assert.match(picker,/resolveVerifiedSelectedMarket\(market\.coin,\[market\],perpOk,spotOk,binanceSpotOk,binanceUsdmOk\)/);
 assert.match(picker,/data-catalog-verified-total=\{catalogCounts\.total\} data-catalog-matches=\{total\}/);
 assert.match(picker,/selectMarketPickerResults\(source, query, kind, favorites, recent, controlledOpen===undefined\?100:source\.length\)/);
 assert.match(picker,/matched\.slice\(pageIndex\*pageSize,\(pageIndex\+1\)\*pageSize\)/);
 assert.match(shell,/openTab\("context"\);setLensOpen\(true\);setLensExpanded\(false\);return;/);
 assert.match(shell,/if\(designRecovery\)\{setDesignSection\("chart"\);setDesignDesktop\(null\);setLensOpen\(false\);setLensExpanded\(false\);\}/);
 assert.match(shell,/if\(!designActive\)setPanelOpen\(false\)/);
 assert.match(timeframes,/title=\{intervalHint\(tf\)\}/);
 assert.match(css,/\.v43-market-search:focus-within\{border-color:transparent;outline:2px solid var\(--vcd-focus,var\(--v19-text\)\)/);
});


test("premium Intelligence explains verified context before technical details and retains reconstructed delta limits",async()=>{
 const {readFileSync}=await import("node:fs");
 const read=name=>readFileSync("src/components/charts/"+name,"utf8");
 const panel=read("veto-charts-context-panel.tsx"),delta=read("veto-charts-decision-delta.tsx"),css=read("veto-chart-design-recovery.css");
 assert.match(panel,/data-vcd-market-brief=\{recoveryLayout\?"true":undefined\}/);
 assert.match(panel,/const sourceLabel=ready\?/);
 assert.match(panel,/recoveryLayout&&<details className="vcd-market-brief-guide"/);
 assert.match(panel,/vcd-structure-readout/);
 assert.match(panel,/<details className="vc-chart-evidence-actions vcd-evidence-export"/);
 assert.ok(panel.indexOf('<section className="v95-object-explanation"')<panel.indexOf('<section className="veto-final-evidence-review"'));
 assert.match(delta,/const usable = ready && delta\.status === "READY" && delta\.before && delta\.after/);
 assert.match(delta,/data-vcd-delta-kind="reconstructed" data-vcd-delta-available=\{!!usable\}/);
 assert.match(delta,/Reconstruction is not a saved prediction/);
 assert.match(css,/\.vcd-evidence-export:not\(\[open\]\)>button\{display:none\}/);
});


test("premium Settings and More preserve focus, explicit renderer support and shared route state",async()=>{
 const {readFileSync}=await import("node:fs");
 const shell=readFileSync("src/components/charts/veto-charts-experience.tsx","utf8");
 const css=readFileSync("src/components/charts/veto-chart-design-recovery.css","utf8");
 assert.ok(shell.includes("onClick={returnToSettingsCategories}")&&shell.includes("returnToSettingsCategories();return;"));
 assert.ok(shell.includes("#v16-advanced-controls .vcd-settings-back"));
 const moreEscape=shell.indexOf("if(moreOpen){event.preventDefault();setMoreOpen(false);");
 const railEscape=shell.indexOf("if(designRecovery&&!railHidden&&railExpanded");
 assert.ok(moreEscape>=0&&railEscape>moreEscape);
 assert.ok(shell.includes("closePanel();setTimelineOpen(false);setHelixPanelOpen(false);setHelixMarker(null);setPositionPlanKey(null);"));
 assert.ok(shell.includes("const section=designDesktop??designSection;"));
 assert.ok(shell.includes("checked={showPriceGrid} disabled={nativePrimaryActive}"));
 assert.ok(shell.includes("checked={showTimeGrid} disabled={nativePrimaryActive}"));
 assert.ok(shell.includes("data-vcd-more-directory aria-expanded={moreOpen}"));
 assert.ok(shell.includes('aria-labelledby="vcd-more-research-title"')&&shell.includes('aria-labelledby="vcd-more-workspace-title"'));
 assert.ok(css.includes(".vcd-more-directory>section>h3{margin:0 0 5px;color:var(--v19-muted)"));
});

test("premium derivatives settles unavailable responses and invalidates paused request ownership",async()=>{
 const {readFileSync}=await import("node:fs");
 const source=readFileSync("src/components/charts/veto-derivatives-panel.tsx","utf8");
 assert.ok(source.includes("controller === pending && canObserve()"));
 assert.ok(source.includes("if (!parsed && isCurrent())"));
 assert.ok(source.includes("result:parsed ? parseDerivativesEnvelope(parsed, symbol, now) : null,loading:false"));
 assert.ok(source.includes("controller = null;\n      previous?.abort();"));
 assert.ok(source.includes('window.addEventListener("offline", reconcile)'));
 assert.ok(source.includes('window.removeEventListener("offline", reconcile)'));
 assert.ok(source.includes("if (controller === pending) controller = null;"));
 assert.ok(source.includes("disabled={!active || state.loading}"));
});


test("premium workspace exposes verified local autosave and a single settings shortcut",async()=>{
 const {readFileSync}=await import("node:fs");
 const read=name=>readFileSync("src/components/charts/"+name,"utf8");
 const workspace=read("veto-chart-workspace.tsx"),shell=read("veto-charts-experience.tsx");
 assert.ok(workspace.includes("localStorage.getItem(CHART_WORKSPACE_KEY)!==serialized"));
 assert.ok(workspace.includes('saveFailed?"unavailable":savedSnapshot===serialized?"saved":"pending"'));
 assert.ok(shell.includes("data-vcd-workspace-save={workspaceSaveStatus}"));
 assert.ok(shell.includes('designNavigate("chart");chooseSettingsCategory("workspace");setToolsExpanded(true);'));
 assert.ok(shell.includes("Layout and secondary chart settings saved in this browser."));
});


test("comparison history demand is bounded, bucketed and owned once per exact source",async()=>{
 const {workspaceHistoryLimit,workspaceHistoryLimits,readChartWorkspace}=await import("../src/domain/chart-workspace.ts");
 const now=1000000000000,span=900000,pane={market:null,interval:"15m"};
 assert.equal(workspaceHistoryLimit(pane,null,now,"hyperliquid"),120);
 assert.equal(workspaceHistoryLimit(pane,now-100*span,now,"hyperliquid"),240);
 assert.equal(workspaceHistoryLimit(pane,now-500*span,now,"hyperliquid"),1000);
 assert.equal(workspaceHistoryLimit(pane,now-10000*span,now,"hyperliquid"),3000);
 assert.equal(workspaceHistoryLimit(pane,now-10000*span,now,"binance-spot"),500);
 assert.equal(workspaceHistoryLimit({...pane,viewCount:200},null,now,"hyperliquid"),500);
 const state=readChartWorkspace({size:4,linked:true,layouts:{4:[pane,{...pane,viewCount:200},{...pane,viewCount:800}]}});
 const market={coin:"BTC",venue:"Hyperliquid",kind:"perp"};
 const sources=[{market,interval:"15m",kind:"FETCH",leader:0},{market,interval:"15m",kind:"SHARED",leader:0},{market,interval:"15m",kind:"SHARED",leader:0}];
 assert.deepEqual(workspaceHistoryLimits(state,sources,null,now),[1000,120,120]);
 assert.deepEqual(workspaceHistoryLimits({...state,linked:false},sources,now-10000*span,now),[1000,120,120]);
 assert.deepEqual(workspaceHistoryLimits(state,sources,now-10000*span,now),[3000,120,120]);
});


test("review comparison uses one compact shared synchronization disclosure",async()=>{
 const {readFileSync}=await import("node:fs");
 const source=readFileSync("src/components/charts/veto-chart-workspace.tsx","utf8");
 const css=readFileSync("src/components/charts/veto-chart-design-recovery.css","utf8");
 assert.equal((source.match(/data-comparison-align-latest/g)||[]).length,1);
 assert.ok(source.includes('const alignmentControls=<div'));
 assert.ok(source.includes('data-vcd-workspace-sync>'));
 assert.ok(source.includes('{alignmentControls}'));
 assert.ok(source.includes('</details>:alignmentControls}'));
 assert.ok(css.includes('.vcd-workspace-sync:not([open])>.vc-comparison-align{display:none}'));
});


test("owner chart polish deduplicates zone salience and preserves observed geometry and uncertainty",async()=>{
 const {readFileSync}=await import("node:fs");
 const canvas=readFileSync("src/components/charts/veto-charts-canvas.tsx","utf8");
 const css=readFileSync("src/components/charts/veto-chart-design-recovery.css","utf8");
 const priority=readFileSync("src/domain/chart-visual-priority.ts","utf8");
 assert.ok(priority.includes('const key=x.kind+":"+x.price;'));
 assert.ok(priority.includes('zoneKeys.get(x.kind+":"+x.price)!==x.id'));
 assert.ok(priority.includes('if(duplicate)roles.set(x.id,"hidden")'));
 assert.ok(canvas.includes('display={recoveryLayout&&visualRole==="hidden"?"none":undefined}'));
 assert.ok(priority.includes('if(!primary.has(x.id)&&primary.size<budget)'));
 assert.ok(canvas.includes('return chartVisualPriority(plottedObjects.map'));
 assert.ok(canvas.includes('evidenceGeometryInView(shape,view)'));
 assert.ok(canvas.includes('return plottedObjects.map((object)'));
 assert.ok(canvas.includes('y1={g.y(object.price)}'));
 assert.ok(canvas.includes('data-structure-kind={structure.candidate ? "SHIFT_CANDIDATE" : "BOS"}'));
 assert.ok(canvas.includes('Возможная смена структуры, не подтверждена.'));
 assert.ok(canvas.includes('ru?"СМЕНА?":"SHIFT?"'));
 assert.ok(css.includes('min-width:44px;min-height:44px'));
});


test("owner intelligence readout localizes observation and distinguishes data from trade authority",async()=>{
 const {readFileSync}=await import("node:fs");
 const read=name=>readFileSync("src/components/charts/"+name,"utf8");
 const panel=read("veto-charts-context-panel.tsx"),shell=read("veto-charts-experience.tsx"),cockpit=read("veto-decision-cockpit.tsx"),memory=read("veto-charts-prospective-memory.tsx"),watch=read("veto-charts-scenario-watch.tsx");
 assert.ok(panel.includes('className="vcd-brief-source"'));
 assert.ok(panel.includes('context.result.lastCloseTime!=null?date(context.result.lastCloseTime,ru)'));
 assert.ok(panel.includes('context.replaying?(ru?"ИСТОРИЧЕСКИЙ ОБЗОР":"HISTORICAL BRIEF")'));
 assert.ok(shell.includes('watch:ru?"Наблюдение":"Watch"'));
 assert.ok(cockpit.includes('data-trade-authorized="false"'));
 assert.ok(cockpit.includes('риск и допуск к исполнению проверяются отдельно'));
 assert.ok(memory.includes('ru?"ЖУРНАЛ ГИПОТЕЗ":"PROSPECTIVE MEMORY"'));
 assert.ok(watch.includes('ru?"VETO · Наблюдение за сценарием":"VETO Scenario Watch"'));
});


test("owner LIVE polish expires silent Binance streams and keeps freshness and authority independent",async()=>{
 const {readFileSync}=await import("node:fs");
 const read=name=>readFileSync("src/components/charts/"+name+".tsx","utf8");
 const cex=read("veto-charts-cex-flow"),live=read("veto-live-market-strip"),derivatives=read("veto-derivatives-panel");
 assert.ok(cex.includes('window.setInterval(()=>{if(!document.hidden)tick();},1_000)'));
 assert.ok(cex.includes('window.clearInterval(timer)'));
 for(const event of ["offline","online"]){assert.ok(cex.includes('window.addEventListener("'+event+'",tick)'));assert.ok(cex.includes('window.removeEventListener("'+event+'",tick)'));}
 assert.ok(cex.includes('freshness(tradesCurrent,state.tradesAt)'));
 assert.ok(cex.includes('freshness(bookCurrent,state.bookAt)'));
 assert.ok(cex.includes('data-trade-authorized="false"'));
 assert.ok(cex.includes('state.book.observedAt===state.bookAt'));
 assert.ok(live.includes('freshness(tradesCurrent,state.tradesAt)'));
 assert.ok(live.includes('freshness(bookCurrent,state.bookAt)'));
 assert.ok(derivatives.includes('data-v67-evidence-state={!eligible ? "NOT_APPLICABLE"'));
});


test("owner localization keeps Russian chart destinations and independent futures metrics readable",async()=>{
 const {readFileSync}=await import("node:fs");
 const read=name=>readFileSync("src/components/charts/"+name+".tsx","utf8");
 const shell=read("veto-charts-experience"),panel=read("veto-charts-context-panel"),futures=read("veto-binance-futures-context");
 assert.ok(shell.includes('labelRu:"Машина времени"'));
 assert.ok(shell.includes('labelRu:"Рыночный радар"'));
 assert.ok(shell.includes('<summary>{labels.paperWorkspace}</summary>'));
 const copy=readFileSync("src/lib/veto-terminal-shell-copy.ts","utf8");
 const shellCopy=copy.slice(copy.indexOf("export const VETO_TERMINAL_SHELL:")).split("\n};")[0];
 for(const [locale,label] of [["ru","Виртуальная торговля"],["en","Paper Workspace"]]){
   const row=shellCopy.split("\n").find(line=>line.startsWith("  "+locale+": {"));
   assert.ok(row?.includes('paperWorkspace: "'+label+'"'),locale+" Paper Workspace");
 }
 assert.ok(panel.includes('ask: "Спросить VETO"'));
 assert.ok(panel.includes('ask: "Ask VETO"'));
 assert.ok(futures.includes('ru?"СТАВКА ФИНАНСИРОВАНИЯ":"DISPLAYED FUNDING"'));
 assert.ok(futures.includes('active && data?.instrumentId === symbol'));
 assert.ok(futures.includes('const active=enabled&&'));
 assert.ok(futures.includes('navigator.onLine'));
 assert.ok(futures.includes('Три отдельных источника; не синхронный поток'));
});


test("owner Fold asset picker has one scroll owner and natural list and footer flow",async()=>{
 const {readFileSync}=await import("node:fs");
 const picker=readFileSync("src/components/charts/veto-market-picker.tsx","utf8");
 const css=readFileSync("src/components/charts/veto-chart-design-recovery.css","utf8");
 assert.ok(picker.includes('data-vcd-catalog-flow={controlledOpen!==undefined?"true":undefined}'));
 assert.ok(picker.includes('catalogRef.current?.scrollTo({top:0,behavior:"auto"})'));
 assert.ok(css.includes('.v43-market-popover[data-vcd-catalog-flow="true"]{display:block;overflow-x:hidden;overflow-y:auto'));
 assert.ok(css.includes('grid-auto-rows:max-content;align-content:start;position:static;height:auto;min-height:0;max-height:none;overflow:visible'));
 assert.ok(css.includes(':is(.vcd-catalog-pagination,.v151-hip3-disclaimer,.v43-market-footer){position:static;inset:auto;height:auto;max-height:none'));
});


test("premium P0 drawing separates visible geometry from touch target and collapses numeric editor",async()=>{
 const {readFileSync}=await import("node:fs");
 const canvas=readFileSync("src/components/charts/veto-charts-canvas.tsx","utf8"),shell=readFileSync("src/components/charts/veto-charts-experience.tsx","utf8"),css=readFileSync("src/components/charts/veto-chart-design-recovery.css","utf8");
 assert.ok(canvas.includes('r={recoveryLayout?20:mobile ? 17 : 13}'));
 assert.ok(canvas.includes('r={recoveryLayout?3.5:6}'));
 assert.ok(canvas.includes('data-manual-zone-fill="true"'));
 assert.ok(canvas.includes('(drawingTool === "cursor" || recoveryLayout) &&'));
 assert.ok(canvas.includes('if (drag.moved || drag.axis) return;'));
 assert.ok(shell.includes('hidden={designActive&&!drawingEditorExpanded}'));
 assert.ok(shell.includes('onClearDrawing={()=>setSelectedDrawingId(null)}'));
 assert.ok(css.includes('[data-drawing-id]:focus-visible{outline:none!important;filter:none}'));
 assert.ok(css.includes('[data-manual-visible-line]{stroke-dasharray:5 2;stroke-width:1.8}'));
});


test("premium drawing translation is atomic, preserves geometry, rejects missing candles and locks",async()=>{
 const {DRAWING_TOOLS,translateManualDrawing,commitDrawingHistory,undoDrawingHistory,redoDrawingHistory,emptyDrawingHistory}=await import("../src/domain/chart-drawings.ts");
 const times=new Set([100,200,300,400,500]);
 for(const [kind,tool] of Object.entries(DRAWING_TOOLS)){
  const drawing={id:kind,origin:"USER",symbol:"BTC",interval:"1h",kind,points:[{time:200,price:10},{time:300,price:15}].slice(0,tool.anchors)};
  const next=translateManualDrawing(drawing,100,2,times);
  assert.ok(next);assert.equal(next.points[0].time,kind==="horizontal"?200:300);assert.equal(next.points[0].price,kind==="vertical"?10:12);
  if(tool.anchors===2){assert.equal(next.points[1].time-next.points[0].time,100);assert.equal(next.points[1].price-next.points[0].price,5);}
  assert.equal(translateManualDrawing({...drawing,locked:true},100,2,times),null);
  assert.equal(translateManualDrawing({...drawing,hidden:true},100,2,times),null);
  if(kind!=="horizontal")assert.equal(translateManualDrawing(drawing,1000,2,times),null);
  if(kind!=="vertical")assert.equal(translateManualDrawing(drawing,0,-100,times),null);
  const saved=commitDrawingHistory(emptyDrawingHistory(),[drawing]);const changed=commitDrawingHistory(saved,[next]);assert.deepEqual(undoDrawingHistory(changed).present,[drawing]);assert.deepEqual(redoDrawingHistory(undoDrawingHistory(changed)).present,[next]);
 }
});


test("premium touch drawing picks nearest overlapping handle in CSS pixels and rejects release-only swipes",async()=>{
 const {nearestDrawingAnchor,drawingPointerMoved}=await import("../src/domain/veto-charts-v83-touch-target.ts");
 const anchors=[{x:10,y:10},{x:20,y:10}];
 assert.equal(nearestDrawingAnchor({x:11,y:10},anchors,1,1),0);
 assert.equal(nearestDrawingAnchor({x:19,y:10},anchors,1,1),1);
 assert.equal(nearestDrawingAnchor({x:15,y:10},anchors,1,1),0);
 assert.equal(nearestDrawingAnchor({x:50,y:10},anchors,1,1),-1);
 assert.equal(nearestDrawingAnchor({x:21,y:10},anchors,2,1,3),1);
 assert.equal(nearestDrawingAnchor({x:NaN,y:10},anchors,1,1),-1);
 assert.equal(drawingPointerMoved({x:10,y:10},{x:13,y:13}),false);
 assert.equal(drawingPointerMoved({x:10,y:10},{x:14,y:13}),true);
 assert.equal(drawingPointerMoved({x:10,y:10},{x:NaN,y:13}),true);
});


test("drawing manager flags are independent undoable actions and survive store roundtrip",async()=>{
 const {DRAWING_TOOLS,changeDrawingFlag,commitDrawingHistory,undoDrawingHistory,redoDrawingHistory,emptyDrawingHistory,isSupportedManualDrawingStore,restoreDrawingHistories,flattenDrawingHistories}=await import("../src/domain/chart-drawings.ts");
 const drawings=Object.entries(DRAWING_TOOLS).map(([kind,tool])=>({id:kind,origin:"USER",symbol:"BTC",interval:"1h",kind,points:[{time:200,price:10},{time:300,price:15}].slice(0,tool.anchors)}));
 const base=commitDrawingHistory(emptyDrawingHistory(),drawings);
 for(const drawing of drawings){
  const locked=changeDrawingFlag(base,drawing.id,"locked");const hidden=changeDrawingFlag(locked,drawing.id,"hidden");
  assert.equal(hidden.present.find(item=>item.id===drawing.id).hidden,true);assert.equal(hidden.present.find(item=>item.id===drawing.id).locked,true);
  assert.deepEqual(undoDrawingHistory(hidden).present,locked.present);assert.deepEqual(redoDrawingHistory(undoDrawingHistory(hidden)).present,hidden.present);
  const stored=JSON.parse(JSON.stringify(hidden.present));assert.equal(isSupportedManualDrawingStore(stored),true);assert.deepEqual(flattenDrawingHistories(restoreDrawingHistories(stored)),stored);
  const shown=changeDrawingFlag(hidden,drawing.id,"hidden");assert.equal(shown.present.find(item=>item.id===drawing.id).hidden,false);
  assert.equal(changeDrawingFlag(shown,drawing.id,"locked").present.find(item=>item.id===drawing.id).locked,false);
 }
 assert.equal(changeDrawingFlag(base,"missing","locked"),base);
});


test("manual price viewport is independent from new candles and preserves zoom anchor",async()=>{
 const {panPriceViewport,zoomPriceViewport,resolvePriceViewport}=await import("../src/domain/chart-price-viewport.ts");
 const origin={low:90,high:110};
 assert.deepEqual(panPriceViewport(origin,25,100),{low:95,high:115});
 assert.deepEqual(panPriceViewport(origin,-25,100),{low:85,high:105});
 const manual=zoomPriceViewport(origin,.5,.25);assert.deepEqual(manual,{low:97.5,high:107.5});
 assert.equal(resolvePriceViewport({low:10,high:1000},manual),manual);
 assert.deepEqual(resolvePriceViewport({low:10,high:1000},null),{low:10,high:1000});
 assert.equal(panPriceViewport(origin,10,0),origin);assert.equal(zoomPriceViewport(origin,NaN),origin);
});


test("premium axes use bounded readable ticks without duplicate time indices or source mutation",async()=>{
 const {premiumPriceTicks,premiumTimeTickIndices}=await import("../src/domain/chart-premium-axis.ts");
 for(const center of [.000001,.003,100,100000])for(const height of [90,200,400,900]){
  const low=center*.93,high=center*1.07,ticks=premiumPriceTicks(low,high,height);
  assert.ok(ticks.length>0&&ticks.length<=10);assert.ok(ticks.every((p,i)=>p>=low&&p<=high&&(i===0||p>ticks[i-1])));
 }
 for(const width of [80,250,500,1200])for(const end of [10,11,12,100]){
  const ticks=premiumTimeTickIndices(10,end,width);assert.equal(new Set(ticks).size,ticks.length);assert.equal(ticks.at(-1),end);assert.ok(ticks.every(i=>i>=10&&i<=end));
 }
 assert.deepEqual(premiumPriceTicks(1,1,100),[]);assert.deepEqual(premiumTimeTickIndices(4,2,100),[]);
});


test("premium axis labels distinguish close prices without changing source and identify UTC day/year boundaries",async()=>{
 const {premiumPriceTickLabels,premiumTimeTickLabel}=await import("../src/domain/chart-premium-axis.ts");
 const ticks=[100.001,100.002,100.003];const original=[...ticks];
 const labels=premiumPriceTickLabels(ticks,value=>value.toFixed(2));
 assert.equal(new Set(labels).size,ticks.length);assert.deepEqual(labels.map(Number),ticks);assert.deepEqual(ticks,original);
 assert.deepEqual(premiumPriceTickLabels([100,200],value=>value.toFixed(2)),["100.00","200.00"]);
 const first=Date.UTC(2026,10,27,23,30),last=Date.UTC(2026,10,28,23,30);
 assert.equal(premiumTimeTickLabel(first,first,last,false,false),"11-27 23:30");
 assert.equal(premiumTimeTickLabel(last,first,last,false,true),"11-28 23:30");
 assert.equal(premiumTimeTickLabel(first,first,first+60000,false,false),"23:30");
 const yearEnd=Date.UTC(2026,11,31,23,0),newYear=Date.UTC(2027,0,1,0,0);
 assert.equal(premiumTimeTickLabel(newYear,yearEnd,newYear,false,false),"27-01-01 00:00");
 assert.equal(premiumTimeTickLabel(newYear,yearEnd,newYear,true,false),"27-01-01");
 assert.equal(premiumTimeTickLabel(NaN,first,last,false,false),"—");
});


test("Smart Highlight respects evidence state, selected drawings, mode and viewport budget",async()=>{
 const {chartHighlightTiers,chartHighlightStyle}=await import("../src/domain/chart-smart-highlight.ts");
 const candidates=[
  {id:"manual:a",kind:"manual",state:"ACTIVE",score:1000,confirmedAt:0,selected:true},
  {id:"confirmed",kind:"structure_event",state:"CONFIRMED",score:99,confirmedAt:4},
  {id:"candidate",kind:"structure_event",state:"CANDIDATE",score:999,confirmedAt:5},
  {id:"broken",kind:"trendline",state:"BROKEN",score:998,confirmedAt:5},
  ...Array.from({length:7},(_,i)=>({id:"zone"+i,kind:"support_zone",state:"ACTIVE",score:50-i,confirmedAt:i})),
 ];
 const snapshot=JSON.stringify(candidates);
 const off=chartHighlightTiers(candidates,"off",800);
 assert.ok([...off.values()].every(tier=>tier==="STANDARD"));
 for(const mode of ["subtle","smart","pro"])for(const width of [180,450,1000]){
  const tiers=chartHighlightTiers(candidates,mode,width);
  assert.equal(tiers.get("manual:a"),"CRITICAL");assert.equal(tiers.get("candidate"),"STANDARD");assert.equal(tiers.get("broken"),"STANDARD");
  assert.ok([...tiers.values()].filter(tier=>tier==="CRITICAL").length<=(mode==="pro"&&width>=380?2:1));
  assert.ok([...tiers.values()].filter(tier=>tier==="IMPORTANT").length<=(mode==="subtle"?1:width<230?2:mode==="pro"&&width>=380?4:3));
  assert.deepEqual(tiers,chartHighlightTiers([...candidates].reverse(),mode,width));
 }
 assert.equal(chartHighlightStyle("CRITICAL","off").strokeBoost,0);
 assert.ok(chartHighlightStyle("CRITICAL","pro").strokeBoost>chartHighlightStyle("IMPORTANT","pro").strokeBoost);
 assert.equal(JSON.stringify(candidates),snapshot);
});


test("Smart Highlight prioritizes a conditional scenario without overriding explicit selection or promoting abstention",async()=>{
 const {chartHighlightTiers,parseHighlightMode,chartHighlightStyle}=await import("../src/domain/chart-smart-highlight.ts");
 const items=[
  {id:"manual:a",kind:"manual",state:"ACTIVE",score:1000,confirmedAt:0,selected:true},
  {id:"scenario:a",kind:"scenario",state:"ACTIVE",score:0,confirmedAt:5,scenarioFocus:true},
  {id:"scenario:wait",kind:"scenario",state:"ABSTAIN",score:900,confirmedAt:5,scenarioFocus:true},
  {id:"event",kind:"structure_event",state:"CONFIRMED",score:100,confirmedAt:5},
 ];
 const narrow=chartHighlightTiers(items,"smart",180);
 assert.equal(narrow.get("manual:a"),"CRITICAL");
 assert.equal(narrow.get("scenario:a"),"IMPORTANT");
 assert.equal(narrow.get("scenario:wait"),"STANDARD");
 const wide=chartHighlightTiers(items,"pro",800);
 assert.equal(wide.get("scenario:a"),"CRITICAL");
 assert.equal(wide.get("scenario:wait"),"STANDARD");
 assert.equal(chartHighlightTiers(items.slice(1),"smart",180).get("scenario:a"),"CRITICAL");
 for(const value of [null,undefined,"PRO","unknown",{},0])assert.equal(parseHighlightMode(value),"off");
 for(const mode of ["off","subtle","smart","pro"])assert.equal(parseHighlightMode(mode),mode);
 assert.ok(chartHighlightStyle("IMPORTANT","smart").opacity>0.35);
});


test("Dynamic Highlight uses closed-bar ATR hysteresis and rejects missing volatility",async()=>{
 const {highlightNearLevel}=await import("../src/domain/chart-smart-highlight.ts");
 assert.equal(highlightNearLevel(100,4,[110,102]),false);
 assert.equal(highlightNearLevel(100,4,[102,103]),true);
 assert.equal(highlightNearLevel(100,4,[102,103,104.9]),true);
 assert.equal(highlightNearLevel(100,4,[102,103,105.1]),false);
 assert.equal(highlightNearLevel(100,4,[102,103,105.1,102]),false);
 assert.equal(highlightNearLevel(100,4,[102,103,105.1,102,103]),true);
 for(const atr of [null,0,-1,NaN,Infinity])assert.equal(highlightNearLevel(100,atr,[100,100]),false);
 assert.equal(highlightNearLevel(100,4,[100,100,NaN]),false);
});
test("Visual confluence requires distinct anchors, matching source and direction, observed geometry",async()=>{
 const {highlightGeometricOverlap,chartHighlightTiers}=await import("../src/domain/chart-smart-highlight.ts");
 const base={state:"ACTIVE",side:"support",source:"Hyperliquid/candleSnapshot",symbol:"BTC",interval:"1h",confirmedAt:10};
 const zone={...base,id:"zone",kind:"support_zone",price:100,anchors:[{time:1,confirmedAt:3}]};
 const trend={...base,id:"line",kind:"trendline",price:100.5,anchors:[{time:5,confirmedAt:7},{time:6,confirmedAt:8}]};
 assert.deepEqual(highlightGeometricOverlap([zone,trend],4,10),new Set(["zone","line"]));
 for(const patch of [{source:"Binance/klines"},{symbol:"ETH"},{interval:"4h"},{side:"resistance"},{price:102},{state:"BROKEN"},{confirmedAt:11},{anchors:[{time:1,confirmedAt:3}]},{anchors:[{time:6,confirmedAt:11}]}]){
  assert.equal(highlightGeometricOverlap([zone,{...trend,...patch}],4,10).size,0);
 }
 assert.equal(highlightGeometricOverlap([zone,trend],null,10).size,0);
 const items=[{id:"near",kind:"support_zone",state:"ACTIVE",score:1,confirmedAt:1,near:true,confluence:true},...Array.from({length:5},(_,i)=>({id:"z"+i,kind:"support_zone",state:"ACTIVE",score:100+i,confirmedAt:1}))];
 assert.equal(chartHighlightTiers(items,"smart",180).get("near"),"IMPORTANT");
 assert.equal(chartHighlightTiers(items,"off",180).get("near"),"STANDARD");
});


test("AutoCharts visual priority preserves selected evidence, distinct families and immutable registry",async()=>{
 const {chartVisualPriority,chartVisualOpacity}=await import("../src/domain/chart-visual-priority.ts");
 const make=(id,kind,price,score,state="ACTIVE",inView=true)=>({id,kind,price,score,state,inView});
 const items=[make("s1","support_zone",100,90),make("s2","support_zone",100,80),make("s3","support_zone",99,70),make("r","resistance_zone",110,60),make("trend","trendline",102,50),make("candidate","structure_event",105,999,"CANDIDATE"),make("outside","support_zone",50,1000,"ACTIVE",false)];
 const before=JSON.stringify(items);
 const {primary,roles,zones}=chartVisualPriority(items,null,"dense");
 assert.deepEqual(primary,new Set(["s1","r","trend"]));assert.equal(zones.get(100),"s1");
 assert.equal(roles.get("s2"),"hidden");assert.equal(roles.get("s3"),"secondary");
 const opposite=make("opposite","resistance_zone",100,75);
 const sharedPrice=chartVisualPriority([...items,opposite],null,"normal");
 assert.notEqual(sharedPrice.roles.get("opposite"),"hidden");
 const selectedDuplicate=chartVisualPriority(items,"s2","dense");
 assert.equal(selectedDuplicate.roles.get("s2"),"primary");
 assert.equal(selectedDuplicate.roles.get("s1"),"hidden");
 assert.equal(roles.get("candidate"),"context");assert.equal(roles.get("outside"),"hidden");
 assert.equal(chartVisualPriority(items,"outside","dense").roles.get("outside"),"hidden");
 assert.deepEqual(chartVisualPriority(items,"outside","dense").primary,primary);
 assert.equal(chartVisualPriority(items,"s2","dense").zones.get(100),"s2");
 assert.deepEqual(chartVisualPriority([...items].reverse(),null,"dense").primary,primary);
 assert.equal(JSON.stringify(items),before);
 assert.ok(chartVisualOpacity("primary")>chartVisualOpacity("secondary"));
 assert.ok(chartVisualOpacity("secondary")>chartVisualOpacity("context"));
 assert.equal(chartVisualOpacity("hidden"),0);
});


test("Evidence visual score explanation matches existing weights and withholds historical or malformed factors",async()=>{
 const {chartVisualScoreBreakdown}=await import("../src/domain/chart-visual-priority.ts");
 const factors={recency:.5,confirmations:.5,structural:.8,proximity:.4,quality:1};
 const snapshot=JSON.stringify(factors);
 const result=chartVisualScoreBreakdown(factors,true);
 assert.equal(result.score,62.5);
 assert.equal(result.components.reduce((total,item)=>total+item.maximum,0),100);
 assert.deepEqual(result.components.map(item=>item.points),[10,7.5,20,10,15]);
 assert.equal(chartVisualScoreBreakdown(factors,false),null);
 for(const value of [NaN,Infinity,-1,2])assert.equal(chartVisualScoreBreakdown({...factors,proximity:value},true),null);
 assert.equal(JSON.stringify(factors),snapshot);
});


test("Decision scenario presentation preserves both range alternatives and exact cancellation rules",async()=>{
 const {displayChartScenarios,chartScenarioDisplayConditions}=await import("../src/domain/chart-scenarios.ts");
 const base={id:"a",category:"ALTERNATIVE",direction:"ABOVE",trigger:110,confirmation:"TWO_FUTURE_CONSECUTIVE_CLOSES",invalidation:90,horizonBars:12,createdAt:10,source:"RECONSTRUCTED_CANDLE_SLICE",algorithmVersion:"veto-conditional-scenarios/10.1",state:"CONDITIONAL",evidenceObjectId:"r",opposingEvidenceObjectId:"s",contextKey:"slice",historicalOutcome:null};
 const below={...base,id:"b",direction:"BELOW",trigger:90,invalidation:110,evidenceObjectId:"s",opposingEvidenceObjectId:"r"};
 const result=displayChartScenarios([below,base,base,{...base,id:"old",contextKey:"old"},{...base,id:"wait",state:"ABSTAIN"}],"slice");
 assert.deepEqual(result.map(s=>s.id),["a","b"]);
 assert.equal(chartScenarioDisplayConditions(base).confirmationOperator,">");
 assert.equal(chartScenarioDisplayConditions(base).invalidationOperator,"≤");
 assert.equal(chartScenarioDisplayConditions(below).confirmationOperator,"<");
 assert.equal(chartScenarioDisplayConditions(below).invalidationOperator,"≥");
 assert.equal(chartScenarioDisplayConditions({...base,opposingEvidenceObjectId:null}).invalidation,null);
 assert.equal(chartScenarioDisplayConditions({...base,invalidation:120}).invalidation,null);
 assert.equal(chartScenarioDisplayConditions({...base,state:"ABSTAIN"}),null);
 assert.equal(chartScenarioDisplayConditions(base).tradeAuthorized,false);
});


test("Analysis Reveal is bounded, optional and only uses available evidence",async()=>{
 const {analysisRevealStage,canRevealAnalysis,ANALYSIS_REVEAL_DURATION_MS}=await import("../src/domain/chart-analysis-reveal.ts");
 const ready={ready:true,replaying:false,waiting:false,sourceFailed:false,visibleCount:3,reducedMotion:false,drawing:false};
 assert.equal(canRevealAnalysis(ready),true);
 for(const patch of [{ready:false},{replaying:true},{waiting:true},{sourceFailed:true},{visibleCount:0},{visibleCount:NaN},{reducedMotion:true},{drawing:true}])assert.equal(canRevealAnalysis({...ready,...patch}),false);
 assert.equal(analysisRevealStage("structure_event",false),"structure");
 assert.equal(analysisRevealStage("support_zone",false),"levels");
 assert.equal(analysisRevealStage("trendline",true),"confluence");
 assert.equal(analysisRevealStage("scenario",false),"scenarios");
 assert.equal(analysisRevealStage("unknown",true),null);
 assert.ok(ANALYSIS_REVEAL_DURATION_MS>=195+155&&ANALYSIS_REVEAL_DURATION_MS<=500);
});


test("Premium price axis collision fallback preserves exact grid values",async()=>{
 const {premiumPriceTickLabels}=await import("../src/domain/chart-premium-axis.ts");
 const ticks=[100.00123,100.00234];
 assert.deepEqual(premiumPriceTickLabels(ticks,value=>value.toFixed(2)).map(Number),ticks);
});


test("long intraday UTC axis labels disambiguate same-day ticks without relocating them",async()=>{
 const {premiumTimeTickLabels}=await import("../src/domain/chart-premium-axis.ts");
 const first=Date.UTC(2026,10,24),last=Date.UTC(2026,10,28);
 const stamps=[first,first+3600000,last];const before=[...stamps];
 for(const ru of [true,false]){
  const labels=premiumTimeTickLabels(stamps,first,last,false,ru);
  assert.equal(new Set(labels).size,3);assert.equal(labels[0],"11-24 00:00");assert.equal(labels[1],"11-24 01:00");
 }
 assert.deepEqual(stamps,before);
 const seconds=[first,first+1000,first+2000];
 assert.equal(new Set(premiumTimeTickLabels(seconds,first,first+2000,false,false)).size,3);
 assert.deepEqual(premiumTimeTickLabels([NaN],first,last,false,false),["—"]);
});


test("Scenario display rejects conflicting identities and noncurrent closed snapshots",async()=>{
 const {displayChartScenarios,chartScenarioDisplayConditions,isScenarioAtClosedSnapshot}=await import("../src/domain/chart-scenario-display.ts");
 const base={id:"a",category:"ALTERNATIVE",direction:"ABOVE",trigger:110,confirmation:"TWO_FUTURE_CONSECUTIVE_CLOSES",invalidation:90,horizonBars:12,createdAt:10,source:"RECONSTRUCTED_CANDLE_SLICE",algorithmVersion:"veto-conditional-scenarios/10.1",state:"CONDITIONAL",evidenceObjectId:"r",opposingEvidenceObjectId:"s",contextKey:"slice",historicalOutcome:null};
 const below={...base,id:"b",direction:"BELOW",trigger:90,invalidation:110,evidenceObjectId:"s",opposingEvidenceObjectId:"r"};
 const conflict={...base,trigger:115};
 for(const items of [[base,below,conflict],[conflict,below,base]])assert.deepEqual(displayChartScenarios(items,"slice").map(s=>s.id),["b"]);
 assert.equal(isScenarioAtClosedSnapshot(base,9),true);
 for(const stamp of [null,8,10,NaN,8.5])assert.equal(isScenarioAtClosedSnapshot(base,stamp),false);
 for(const patch of [{horizonBars:13},{historicalOutcome:"WIN"},{algorithmVersion:"other"},{evidenceObjectId:null},{trigger:NaN},{category:"UNCERTAIN"},{source:"other"}]){
  const s={...base,...patch};assert.equal(isScenarioAtClosedSnapshot(s,9),false);assert.equal(chartScenarioDisplayConditions(s),null);
 }
});


test("comparison cursor avoids self-echo and narrow workspace controls stay reachable",async()=>{
 const {readFileSync}=await import("node:fs");
 const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
 const workspace=read("src/components/charts/veto-chart-workspace.tsx");
 const parent=read("src/components/charts/veto-charts-experience.tsx");
 const css=read("src/components/charts/veto-chart-design-recovery.css");
 assert.ok(workspace.includes('cursorOwner!==`comparison:${paneId}`?sharedCursor:null'));
 assert.ok(workspace.includes("linkedTimeCursor={externalCursor}"));
 // exactOptionalPropertyTypes requires an explicit null for an absent owner.
 assert.ok(workspace.includes("cursorOwner={cursorOwner??null}"));
 // Execute the real forwarding and self-echo expressions, not just their spelling.
 const forward=workspace.match(/cursorOwner=\{(cursorOwner\?\?null)\}/)?.[1];
 const filter=workspace.match(/const externalCursor=([^;]+);/)?.[1];
 assert.ok(forward&&filter);
 const normalize=new Function("cursorOwner","return "+forward);
 const receive=new Function("linked","cursorOwner","paneId","sharedCursor","return "+filter);
 assert.equal(normalize(undefined),null);
 assert.equal(normalize(null),null);
 assert.equal(normalize("comparison:a"),"comparison:a");
 assert.equal(receive(true,normalize("comparison:a"),"a",100),null);
 assert.equal(receive(true,normalize("comparison:a"),"b",100),100);
 assert.equal(receive(true,normalize("svg"),"a",200),200);
 assert.equal(receive(true,normalize(undefined),"a",null),null);
 assert.equal(receive(false,normalize("svg"),"a",200),null);
 assert.ok(parent.includes("cursorOwner={workspaceCursorState?.owner??null}"));
 assert.ok(parent.includes("setActiveWorkspacePane(index);setWorkspaceCursorState(null);"));
 assert.ok(css.includes("grid-template-columns:repeat(2,minmax(0,1fr));width:100%;gap:4px"));
 assert.ok(css.includes(".vcd-active-pane-controls>select:first-of-type{grid-column:1/-1}"));
 assert.ok(css.includes(".v10-canvas-foot>[data-v85-zoom-controls]{max-width:100%;flex-wrap:wrap}"));
});


test("Dynamic highlight uses only contiguous post-confirmation closes at the observed boundary",async()=>{
 const {highlightNearObservedBoundary:near}=await import("../src/domain/chart-smart-highlight.ts");
 const base={kind:"support_zone",state:"ACTIVE",price:100,confirmedAt:30,endTime:50,endPrice:100,anchors:[{time:10,price:100,confirmedAt:30}]};
 const rows=prices=>prices.map((close,i)=>({closeTime:10*(i+1),close}));
 assert.equal(near({...base,confirmedAt:50},4,rows([100,100,100,100,100]),10,50),false);
 assert.equal(near(base,4,rows([100,100,110,102,103]),10,50),true);
 const line={...base,kind:"trendline",price:140,confirmedAt:20,endPrice:140,anchors:[{time:10,price:100,confirmedAt:20}]};
 assert.equal(near(line,4,rows([100,110,120,130,140]),10,50),true);
 assert.equal(near(line,4,rows([140,140,140,140,140]),10,50),false);
 assert.equal(near(base,4,[{closeTime:30,close:100},{closeTime:50,close:100}],10,50),false);
 assert.equal(near({...base,state:"BROKEN"},4,rows([100,100,100,100,100]),10,50),false);
 assert.equal(near(base,4,rows([100,100,100,100,100]),10,60),false);
 assert.equal(near(base,null,rows([100,100,100,100,100]),10,50),false);
});


test("shared comparison drawings use one scoped undo ledger for all nine tools",async()=>{
 const {DRAWING_TOOLS,applySharedDrawingAction,flattenDrawingHistories,restoreDrawingHistories,drawingHistoryKey}=await import("../src/domain/chart-drawings.ts");
 const observed=new Set([10,20,30,40]),symbol="BTC",interval="1h",key=drawingHistoryKey(symbol,interval);
 const other={id:"other",origin:"USER",symbol:"ETH",interval,kind:"horizontal",points:[{time:10,price:200}]};
 let histories=restoreDrawingHistories([other]);
 for(const [kind,tool] of Object.entries(DRAWING_TOOLS)){
  const drawing={id:kind,origin:"USER",symbol,interval,kind,points:[{time:10,price:100},{time:20,price:105}].slice(0,tool.anchors)};
  histories=applySharedDrawingAction(histories,symbol,interval,observed,{kind:"create",drawing});
 }
 assert.equal(histories[key].present.length,9);
 assert.deepEqual(histories["ETH:1h"].present,[other]);
 const horizontal=histories[key].present.find(d=>d.id==="horizontal");
 const moved=applySharedDrawingAction(histories,symbol,interval,observed,{kind:"translate",original:horizontal,timeDelta:10,priceDelta:5});
 assert.equal(moved[key].present.find(d=>d.id==="horizontal").points[0].price,105);
 assert.equal(applySharedDrawingAction(moved,symbol,interval,observed,{kind:"translate",original:horizontal,timeDelta:10,priceDelta:5}),moved);
 const hidden=applySharedDrawingAction(moved,symbol,interval,observed,{kind:"flag",id:"horizontal",flag:"hidden"});
 assert.equal(applySharedDrawingAction(hidden,symbol,interval,observed,{kind:"anchor",id:"horizontal",index:0,point:{time:20,price:111}}),hidden);
 const undo=applySharedDrawingAction(hidden,symbol,interval,observed,{kind:"undo"});
 assert.deepEqual(undo[key].present,moved[key].present);
 const redo=applySharedDrawingAction(undo,symbol,interval,observed,{kind:"redo"});
 assert.deepEqual(redo[key].present,hidden[key].present);
 assert.equal(applySharedDrawingAction(redo,symbol,"30m",observed,{kind:"delete",id:"horizontal"}),redo);
 assert.equal(applySharedDrawingAction(redo,"ETH",interval,observed,{kind:"create",drawing:horizontal}),redo);
 assert.equal(applySharedDrawingAction(redo,symbol,interval,observed,{kind:"create",drawing:{...horizontal,id:"future",points:[{time:50,price:100}]}}),redo);
 const deleted=applySharedDrawingAction(redo,symbol,interval,observed,{kind:"delete",id:"horizontal"});
 assert.equal(deleted[key].present.length,8);
 assert.deepEqual(flattenDrawingHistories(restoreDrawingHistories(flattenDrawingHistories(deleted))),flattenDrawingHistories(deleted));
});

test("shared drawing transaction rejects global or per-market overflow atomically",async()=>{
 const {applySharedDrawingAction,restoreDrawingHistories,MAX_DRAWINGS_PER_MARKET,MAX_DRAWINGS_TOTAL}=await import("../src/domain/chart-drawings.ts");
 const make=(symbol,id)=>({id,origin:"USER",symbol,interval:"1h",kind:"horizontal",points:[{time:10,price:100}]});
 const observed=new Set([10]);
 const market=restoreDrawingHistories(Array.from({length:MAX_DRAWINGS_PER_MARKET},(_,i)=>make("BTC",String(i))));
 assert.equal(applySharedDrawingAction(market,"BTC","1h",observed,{kind:"create",drawing:make("BTC","overflow")}),market);
 const full=restoreDrawingHistories(Array.from({length:MAX_DRAWINGS_TOTAL},(_,i)=>make("M"+Math.floor(i/MAX_DRAWINGS_PER_MARKET),String(i))));
 assert.equal(applySharedDrawingAction(full,"BTC","1h",observed,{kind:"create",drawing:make("BTC","overflow")}),full);
});


test("extended intervals preserve research store and atomic coordinate undo",async()=>{
 const {DRAWING_TOOLS,applyDrawingHistoryAction:apply,emptyDrawingHistory,validResearchDrawingStore,supportsResearchDrawingHistory}=await import("../src/domain/chart-drawings.ts");
 const observed=new Set([10,20,30,40]);
 for(const interval of ["1m","3m","30m","2h","8h","12h"]){
  let h=emptyDrawingHistory();assert.ok(supportsResearchDrawingHistory(interval));
  for(const [kind,tool] of Object.entries(DRAWING_TOOLS)){
   const drawing={id:kind,origin:"USER",symbol:"BTC",interval,kind,points:[{time:10,price:100},{time:20,price:105}].slice(0,tool.anchors)};
   assert.equal(apply(h,"BTC",interval,observed,{kind:"create",drawing}),h);
   h=apply(h,"BTC",interval,observed,{kind:"create",drawing},true);
  }
  assert.equal(h.present.length,9);assert.ok(validResearchDrawingStore(h.present,"BTC",interval));
  const original=h.present.find(d=>d.kind==="trendline"),points=[{time:20,price:101},{time:30,price:102}];
  const next=apply(h,"BTC",interval,observed,{kind:"coordinates",original,points},true);
  assert.equal(next.past.length,h.past.length+1);assert.deepEqual(next.present.find(d=>d.id===original.id).points,points);
  assert.deepEqual(apply(next,"BTC",interval,observed,{kind:"undo"},true).present,h.present);
  assert.equal(apply(next,"BTC",interval,observed,{kind:"coordinates",original,points},true),next);
  assert.equal(apply(h,"BTC",interval,observed,{kind:"coordinates",original,points:[{time:20,price:101},{time:20,price:102}]},true),h);
  const locked=apply(h,"BTC",interval,observed,{kind:"flag",id:original.id,flag:"locked"},true);
  assert.equal(apply(locked,"BTC",interval,observed,{kind:"delete",id:original.id},true),locked);
 }
});


test("recovery pinch locks independent axes and preserves exact price anchor",async()=>{
 const {priceChartPinchAxes:axes,pinchPriceViewport:pinch,resolvePriceViewport,priceGestureTarget}=await import("../src/domain/chart-price-viewport.ts");
 assert.deepEqual(axes(100,5),{x:true,y:false});
 assert.deepEqual(axes(5,100),{x:false,y:true});
 assert.deepEqual(axes(80,60),{x:true,y:true});
 assert.deepEqual(axes(10,10),{x:false,y:false});
 assert.deepEqual(axes(NaN,40),{x:false,y:false});
 const origin={low:90,high:110};
 assert.deepEqual(pinch(origin,80,160,.5,.5),{low:95,high:105});
 assert.deepEqual(pinch(origin,80,40,.5,.5),{low:80,high:120});
 assert.deepEqual(pinch(origin,80,80,.5,.75),{low:95,high:115});
 assert.deepEqual(pinch(origin,80,160,.25,.75),{low:102.5,high:112.5});
 assert.equal(pinch(origin,80,80,.5,.5),origin);
 assert.equal(pinch(origin,80,0,.5,.5),null);
 assert.equal(pinch(origin,80,160,-.1,.5),null);
 assert.equal(pinch(origin,80,Infinity,.5,.5),null);
 assert.equal(pinch({low:110,high:90},80,160,.5,.5),null);
 const manual=pinch(origin,80,160,.5,.5);
 assert.equal(resolvePriceViewport({low:1,high:1000},manual),manual);
 assert.deepEqual(origin,{low:90,high:110});
 const {readFileSync}=await import("node:fs");
 const canvas=readFileSync("src/components/charts/veto-charts-canvas.tsx","utf8");
 assert.ok(canvas.includes('recoveryLayout?priceChartPinchAxes(drag.pinchX,drag.pinchY):{x:true,y:false}'));
 assert.ok(canvas.includes('priceGestureTarget(drag.priceRange,next,manualPriceRef.current!==null)'));
 assert.ok(canvas.includes('if(target)updatePriceRange(target)'));
 assert.equal(priceGestureTarget(origin,pinch(origin,80,80,.5,.5),false),null);
 assert.equal(priceGestureTarget(origin,{...origin},false),null);
 assert.equal(priceGestureTarget(origin,pinch(origin,80,0,.5,.5),true),null);
 assert.deepEqual(priceGestureTarget(origin,manual,false),{low:95,high:105});
 assert.deepEqual(priceGestureTarget(origin,pinch(origin,80,80,.5,.5),true),origin);
});


test("Smart Highlight defaults only absent preference and keeps explicit choices",async()=>{
 const {readHighlightPreference,parseHighlightMode,DEFAULT_HIGHLIGHT_MODE}=await import("../src/domain/chart-smart-highlight.ts");
 assert.equal(DEFAULT_HIGHLIGHT_MODE,"smart");
 assert.equal(readHighlightPreference(null),"smart");
 assert.equal(readHighlightPreference(undefined),"smart");
 for(const mode of ["off","subtle","smart","pro"])assert.equal(readHighlightPreference(mode),mode);
 assert.equal(readHighlightPreference("invalid"),"off");
 assert.equal(parseHighlightMode(null),"off","existing strict parser contract");
 const {readFileSync}=await import("node:fs");
 const read=name=>readFileSync("src/components/charts/"+name,"utf8");
 const canvas=read("veto-charts-canvas.tsx"),shell=read("veto-charts-experience.tsx"),research=read("veto-extended-timeframe-research.tsx"),preference=read("veto-chart-highlight-preference.tsx");
 assert.ok(shell.includes("<VetoSmartHighlightSettings ru={ru}/>"));
 assert.ok(research.includes("<VetoSmartHighlightSettings ru={ru}/>"));
 assert.ok(preference.includes('data-vcd-highlight-choice={id} aria-pressed={mode===id}'));
 assert.ok(preference.includes('window.localStorage.getItem(HIGHLIGHT_STORAGE_KEY)===next'));
 assert.ok(preference.includes('sessionPreference=saved?undefined:next'));
 assert.ok(canvas.includes('const {mode:highlightMode}=useChartHighlightPreference()'));
 assert.ok(!canvas.includes('<select data-vcd-highlight-mode'));
 const footer=canvas.slice(canvas.indexOf('className="v10-canvas-foot"'));
 assert.ok(!footer.includes('data-vcd-reveal-action'));
 assert.ok(canvas.includes('className="vcd-autoanalysis-menu"'));
 assert.ok(canvas.includes('{!recoveryLayout&&candleRibbon}'));
 assert.ok(canvas.includes('className="vcd-ohlcv" hidden={pinnedVisible}'));
 assert.ok(canvas.includes('{(!recoveryLayout||drawingTool!=="cursor")&&<span>'));
});


test("professional section Escape owns navigation before drawing rail and restores visible focus",async()=>{
 const {readFileSync}=await import("node:fs");
 const source=readFileSync("src/components/charts/veto-charts-experience.tsx","utf8");
 const begin=source.indexOf("if(designRecovery&&(quickOpen||lensOpen))return;");
 const more=source.indexOf("if(moreOpen){event.preventDefault();setMoreOpen(false);",begin);
 const panel=source.indexOf('if(designRecovery&&!extendedResearch&&!analysisFullscreen&&(designSection!=="chart"',more);
 const rail=source.indexOf("if(designRecovery&&!railHidden&&railExpanded",panel);
 assert.ok(begin>=0&&more>begin&&panel>more&&rail>panel);
 const handler=source.slice(panel,rail);
 assert.match(handler,/closePanel\(\);setTimelineOpen\(false\)/);
 assert.match(handler,/setPositionPlanKey\(null\)/);
 assert.match(handler,/mobileChart\.focus\(\{preventScroll:true\}\)/);
 assert.match(handler,/desktopTrigger\.focus\(\{preventScroll:true\}\)/);
 assert.doesNotMatch(handler,/setView\(|setSymbol\(|setInterval\(|setReplay\(|setHistories\(/);
});


test("secondary plot drawing manager is actionable and stays scoped to its active pane",async()=>{
 const {readFileSync}=await import("node:fs");
 const source=readFileSync("src/components/charts/veto-chart-workspace.tsx","utf8");
 assert.ok(source.includes("onShowDrawings={showPaneDrawings}"));
 assert.ok(source.includes("ref={drawingManager}"));
 assert.ok(source.includes("onActivate?.(paneIndex);"));
 assert.ok(source.includes("manager.open=true;"));
 assert.ok(source.includes("if(!drawingManagerRequested||!reviewLayout||activePane!==paneIndex)return;"));
 assert.ok(source.includes("setDrawingManagerRequested(true);"));
 assert.ok(source.includes("onPointerDown={event=>event.stopPropagation()} onClick={showPaneDrawings}"));
 assert.ok(source.includes('manager.querySelector("summary")?.focus({preventScroll:true})'));
 assert.ok(source.includes('if(!manager||!manager.getClientRects().length)return;'));
 assert.ok(source.includes('if(reviewLayout&&activePane!==paneIndex){setPaneDrawingId(null);setPaneDrawingTool("cursor");}'));
 assert.ok(source.includes("if(!paneDrawingEditable||!market)return;"));
 assert.ok(source.includes("applyDrawingHistoryAction(old,market.coin,pane.interval,drawingObserved,action,true)"));
 assert.ok(source.includes("applySharedDrawingAction(old,market.coin,pane.interval,drawingObserved,action)"));
});
