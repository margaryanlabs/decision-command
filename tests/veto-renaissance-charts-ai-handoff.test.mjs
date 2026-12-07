import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chartAiAssetHref,decisionAiAssetHref,decisionAiNavigationAvailable,dialogueAuthReturnPath} from "../src/domain/veto-pcc-ai-handoff.ts";

test("chart handoff retains the exact admitted public asset and locale",()=>{
 for(const symbol of ["BTC","ETH","SOL"])for(const locale of ["en","ru"]){
  const expected="/veto-ai?symbol="+symbol+(locale==="ru"?"&lang=ru":"");
  assert.equal(chartAiAssetHref(symbol,locale),expected);
  assert.equal(decisionAiAssetHref(symbol,locale),expected);
 }
});
test("unknown chart identifiers never leak into the handoff or default to BTC",()=>{
 for(const symbol of [undefined,null,0,{},["BTC"],"BTCUSDT","AAPL","EUR/USD","BINANCE:SPOT:BTCUSDT","BINANCE:USDM:ETHUSDT","BTC&owner=private","//example.invalid","btc"," BTC",""]){
  assert.equal(chartAiAssetHref(symbol,"en"),"/veto-ai?symbol=unsupported");
  assert.equal(chartAiAssetHref(symbol,"ru"),"/veto-ai?symbol=unsupported&lang=ru");
  assert.equal(decisionAiAssetHref(symbol,"en"),null);
 }
});
test("invalid locale, review-only builds and auth return behavior stay restricted",()=>{
 for(const locale of [undefined,null,"hy","ru&owner=private",{}]){
  assert.equal(chartAiAssetHref("BTC",locale),null);
 }
 assert.equal(decisionAiNavigationAvailable(true,"true"),false);
 assert.equal(decisionAiNavigationAvailable(false,"false"),false);
 assert.equal(decisionAiNavigationAvailable(true,"false"),true);
 for(const symbol of ["BTC","ETH","SOL"]){
  assert.equal(dialogueAuthReturnPath(symbol+"USDT","ru"),chartAiAssetHref(symbol,"ru"));
 }
 assert.equal(dialogueAuthReturnPath("AAPL","ru"),"/veto-ai");
});

test("global navigation prioritizes active products without promoting frozen workspaces",()=>{
 const nav=readFileSync(new URL("../src/components/charts/veto-charts-global-nav.tsx",import.meta.url),"utf8");
 assert.ok(nav.includes('const primary = [trade, ai, eye, helix]'));
 for(const route of ["/veto-charts","/veto-ai","/eye-lite","/helix-private","/account","/support","/pricing"]){
  assert.ok(nav.includes('"'+route+'"'),route);
 }
 for(const route of ["/invest","/portfolio","/community","/charts-bots"]){
  assert.ok(!nav.includes('"'+route+'"'),route);
 }
 assert.ok(nav.includes('aria-current={activations === to ? "page" : undefined}'));
});

test("Charts public surfaces respect D096 freeze without removing research tools",()=>{
 const read=p=>readFileSync(new URL("../src/components/charts/"+p,import.meta.url),"utf8");
 const chart=read("veto-charts-experience.tsx"),footer=read("veto-charts-public-footer.tsx");
 for(const route of ["/community","/charts-bots","/portfolio","/invest"]){
  assert.ok(!chart.includes('to="'+route+'"'),route);
 }
 assert.ok(!chart.includes("/community?compose="));
 assert.ok(!footer.includes('"/community"'));
 for(const marker of ["data-veto-chart-ai-handoff","<SynapseEntry","setAutoTradeOpen(true)","chooseSpace(\"research\")"]){
  assert.ok(chart.includes(marker),marker);
 }
 for(const route of ["/support","/privacy","/terms","/risk-disclosure"]){
  assert.ok(footer.includes('"'+route+'"'),route);
 }
});
