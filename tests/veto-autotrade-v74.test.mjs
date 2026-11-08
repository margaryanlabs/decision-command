import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  illustrativeAutotradeCandles, buildRetrospectiveTrades,
  validAutotradeBalance, isClosedAutotradeCandle,
  autotradeDrawdown,
} from "../src/domain/veto-autotrade-private.ts";

const page=readFileSync(new URL("../src/components/charts/veto-autotrade-experience.tsx",import.meta.url),"utf8");
const chart=readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx",import.meta.url),"utf8");
const css=readFileSync(new URL("../src/components/charts/veto-autotrade.css",import.meta.url),"utf8");
const review=readFileSync(new URL("../review/charts/main.tsx",import.meta.url),"utf8");
const route=readFileSync(new URL("../src/routes/veto-auto-trade.tsx",import.meta.url),"utf8");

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
test("Chart contains an actual corner entry and review preview routes to V74 Auto Trade",()=>{
  assert.match(chart,/data-v74-auto-trade-entry/);
  assert.match(chart,/href="\/veto-auto-trade"/);
  assert.match(review,/path:"\/veto-auto-trade"/);
  assert.match(route,/createFileRoute\("\/veto-auto-trade"\)/);
  assert.match(route,/noindex,nofollow,noarchive/);
  assert.match(css,/\.v74-auto-trade-entry/);
  assert.match(css,/@media\(max-width:660px\)/);
});
test("UI separates real trading lock, as-of source and retrospective receipts",()=>{
  assert.match(page,/REAL TRADING/);
  assert.match(page,/COMING SOON/);
  assert.match(page,/HYPERLIQUID/);
  assert.match(page,/EX-POST/);
  assert.match(page,/generatedAt/);
  assert.match(page,/source/); // review source is visibly historical or sample.
  assert.doesNotMatch(page,/placeOrder|exchange\.order|sendTransaction/);
});
