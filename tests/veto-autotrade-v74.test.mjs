import "./veto-forward-paper-live.test.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  illustrativeAutotradeCandles, buildRetrospectiveTrades, buildBestCaseRetrospectiveTrades,
  validAutotradeBalance, isClosedAutotradeCandle,
  autotradeDrawdown, autotradePreviewCursor,
} from "../src/domain/veto-autotrade-private.ts";

const page=readFileSync(new URL("../src/components/charts/veto-autotrade-experience.tsx",import.meta.url),"utf8");
const chart=readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx",import.meta.url),"utf8");
const css=readFileSync(new URL("../src/components/charts/veto-autotrade.css",import.meta.url),"utf8");
const review=readFileSync(new URL("../review/charts/main.tsx",import.meta.url),"utf8");

test("custom balance accepts bounded positive USD, not NaN or infinity",()=>{
  assert.equal(validAutotradeBalance("1000"),1000);
  assert.equal(validAutotradeBalance(123456.78),123456.78);
  for(const v of ["",0,-1,Infinity,NaN,"oops",1e13])assert.equal(validAutotradeBalance(v),null);
});
test("preview candle source is synthetic, market-specific, and bounded",()=>{
  const btc=illustrativeAutotradeCandles("BTC"), eth=illustrativeAutotradeCandles("ETH");
  assert.equal(btc.length,116);
  assert.equal(eth.length,116);
  assert.ok(btc[0].open>10000);
  assert.ok(eth[0].open<10000);
  assert.ok(btc.every(c=>isClosedAutotradeCandle(c,Date.now())));
});
test("ex-post scenario has actual generation time and retrospective historical timestamps",()=>{
  const rows=illustrativeAutotradeCandles();
  const now=Date.now();
  const t=buildRetrospectiveTrades(rows,1000,"balanced","H01",now);
  assert.ok(t.length>=7, "enough completed moves for a useful preview");
  assert.ok(t.some(x=>x.pnl>0), "winning examples");
  assert.ok(t.some(x=>x.pnl<0), "counterexample loss");
  assert.ok(t.every(x=>x.generatedAt===now&&x.exitedAt<now&&x.enteredAt<x.exitedAt));
  assert.ok(t.every(x=>x.source==="HISTORICAL_EX_POST"));
  assert.ok(t.every(x=>x.fee>=0&&x.slippage>=0));
  for(let i=0;i<t.length;i++){
    const previous=i===0?1000:t[i-1].balanceAfter;
    assert.ok(Math.abs(t[i].balanceAfter-previous-t[i].pnl)<1e-6);
  }
  assert.ok(autotradeDrawdown(t,1000)>=0);
});
test("cannot infer a trade from future or unfinished OHLC",()=>{
  const rows=illustrativeAutotradeCandles();
  const last=rows.at(-1);
  assert.ok(last);
  const future={...last,openTime:Date.now()+60000,closeTime:Date.now()+359999};
  assert.equal(isClosedAutotradeCandle(future,Date.now()),false);
  assert.equal(buildRetrospectiveTrades([future],1000,"aggressive","H01").length,0);
  assert.equal(buildRetrospectiveTrades(rows,0,"balanced","H01").length,0);
});
test("Auto Trade is an embedded mode of the original chart, never a separate website",()=>{
  assert.match(chart,/data-v74-auto-trade-entry/);
  assert.match(chart,/setAutoTradeOpen\(value=>!value\)/);
  assert.match(chart,/VetoPrivateAutoTrade ru=\{ru\}/);
  assert.match(chart,/autoTradeOpen && <div id="v74-auto-trade-native"/);
  assert.doesNotMatch(chart,/href="\/veto-auto-trade"/);
  assert.doesNotMatch(review,/path:"\/veto-auto-trade"/);
  assert.match(css,/\.v74-auto-trade-entry/);
  assert.match(css,/\.v74-at-overlay/);
  assert.match(css,/--v19-bg/);
  assert.match(css,/--v19-accent/);
  assert.match(chart,/VetoTerminalHeader/);
  assert.match(chart,/VetoChartsCanvas/);
  assert.doesNotMatch(css,/\.veto-autotrade\s*\{/);
  assert.match(css,/@media\(max-width:600px\)/);
});
test("Native VETO UI preserves an accessible close operation and makes source class visible",()=>{
  assert.match(page,/role="dialog" aria-modal="true"/);
  assert.match(page,/onClose\(\)/);
  assert.match(page,/REAL TRADING/);
  assert.match(page,/COMING SOON/);
  assert.match(page,/HYPERLIQUID/);
  assert.match(page,/SYNTHETIC SAMPLE/);
  assert.match(page,/EX-POST/);
  assert.match(page,/selected.generatedAt/);
  assert.match(page,/source/);
  assert.doesNotMatch(page,/placeOrder|exchange\.order|sendTransaction/);
});

test("mobile launches with populated historical context rather than empty one-bar chart",()=>{
  assert.equal(autotradePreviewCursor(116),78);
  assert.equal(autotradePreviewCursor(160),108);
  assert.equal(autotradePreviewCursor(0),0);
  assert.equal(autotradePreviewCursor(1),0);
  assert.match(page,/useState\(\(\)=>autotradePreviewCursor\(116\)\)/);
  assert.match(page,/setCursor\(autotradePreviewCursor\(closed.length\)\)/);
  assert.match(page,/data-v74-mobile-first-fold/);
  assert.match(page,/className="v74-at-command-play"/);
  assert.match(page,/className="v74-at-settings-toggle"/);
  assert.match(page,/className="v74-at-flow"/);
});
test("VETO mobile dashboard prioritizes chart, moves settings to overlay and prevents giant SVG icon",()=>{
  assert.match(css,/\.v74-at-chart\{order:1\}/);
  assert.match(css,/\.v74-at-flow\{order:2\}/);
  assert.match(css,/\.v74-at-stats\{order:3\}/);
  assert.match(css,/\.v74-at-config\[data-mobile-open="true"\]/);
  assert.match(css,/\.v74-at-equity > \.v74-at-section svg/);
  assert.match(css,/max-width:16px!important/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.doesNotMatch(page,/placeOrder|orderApi|sendTransaction/);
});


test("historical replay has interactive scrubbing and direct next-event navigation",()=>{
  assert.match(page,/data-v74-replay-timeline/);
  assert.match(page,/type="range" min="0"/);
  assert.match(page,/onChange=\{e=>onSeek\(Number\(e\.target\.value\)\)\}/);
  assert.match(page,/const seek=\(index:number\)=>\{setRunning\(false\)/);
  assert.match(page,/const nextTrade=\(\)=>/);
  assert.match(page,/setSelectedId\(next\.id\)/);
  assert.match(page,/aria-label=\{ru\?"Следующая историческая сделка"/);
  assert.match(page,/v74-at-selected-beacon/);
  assert.match(page,/v74-at-playhead-pulse/);
  assert.match(css,/\.v74-at-timeline-track input\[type="range"\]/);
  assert.match(css,/\.v74-at-next-event/);
});

test("Best Case Hindsight chooses only AFTER bar close and reports profitable ex-post examples",()=>{
 const now=Date.now();
 const bars=illustrativeAutotradeCandles("BTC");
 const records=buildBestCaseRetrospectiveTrades(bars,1000,"balanced","H01",now);
 assert.ok(records.length>=5,"a useful retrospective sample must be present");
 assert.ok(records.every(t=>t.pnl>0));
 assert.ok(records.every(t=>t.reasonCode==="HINDSIGHT_BEST_CASE"));
 assert.ok(records.every(t=>t.source==="HISTORICAL_EX_POST"));
 assert.ok(records.every(t=>t.enteredAt<t.exitedAt && t.exitedAt<now));
 assert.ok(records.every(t=>t.generatedAt===now));
 for(let i=0;i<records.length;i++){
   const prev=i?records[i-1].balanceAfter:1000;
   assert.ok(Math.abs(records[i].balanceAfter-prev-records[i].pnl)<1e-6);
   assert.ok(records[i].fee>0&&records[i].slippage>0);
 }
 assert.ok(records.at(-1).balanceAfter>1000);
 const future={...bars[0],openTime:now+60_000,closeTime:now+119_999};
 assert.equal(buildBestCaseRetrospectiveTrades([future],1000,"balanced","H01",now).length,0);
 const flat={...bars[0],close:bars[0].open,high:bars[0].open*1.001,low:bars[0].open*.999};
 assert.equal(buildBestCaseRetrospectiveTrades([flat],1000,"balanced","H01",now).length,0);
});
test("Hindsight has source/method labels and never contaminates true Paper fills",()=>{
 const forward=readFileSync(new URL("../src/components/charts/veto-auto-paper-live.tsx",import.meta.url),"utf8");
 assert.match(forward,/data-veto-private-hindsight/);
 assert.match(forward,/import\("\.\/veto-autotrade-experience"\)/);
 assert.match(forward,/mode==="hindsight"/);
 assert.match(forward,/onClose=\{\(\)=>setMode\("forward"\)\}/);
 assert.match(page,/BEST CASE \/ EX-POST/);
 assert.match(page,/HINDSIGHT_BEST_CASE/);
 assert.match(page,/not a forward trading track record/i);
 assert.match(page,/HISTORICAL \/ EX-POST/);
 assert.doesNotMatch(page,/rpc\("veto_chart_paper_worker_record"/);
 assert.doesNotMatch(page,/rpc\("veto_chart_paper_control"/);
});
