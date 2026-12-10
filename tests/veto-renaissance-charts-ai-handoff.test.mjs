import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {RENAISSANCE_WORKSPACES} from "../src/domain/veto-charts-workspaces.ts";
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
 assert.ok(nav.includes('const primary = [today, trade, ai, eye, helix]'));
 for(const key of ["today","terminal","ai","atlas","helix"]){
  assert.ok(nav.includes("RENAISSANCE_WORKSPACES."+key),key);
 }
 for(const route of ["/account","/support","/pricing"]){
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

test("Today and product directory reuse existing routes without adding access grants",()=>{
 assert.deepEqual(RENAISSANCE_WORKSPACES,{today:"/account",terminal:"/veto-charts",ai:"/veto-ai",atlas:"/eye-lite",helix:"/helix-private"});
 const read=p=>readFileSync(new URL("../src/components/charts/"+p,import.meta.url),"utf8");
 const today=read("veto-charts-member-command.tsx"),directory=read("veto-personal-workspaces.tsx");
 assert.ok(today.includes("data-renaissance-today-links"));
 assert.ok(today.includes("decisionAiNavigationAvailable(chartsProductSite"));
 assert.ok(today.includes('{helix&&<a'));
 assert.ok(today.includes('RENAISSANCE_WORKSPACES.helix+"?mode=paper"'));
 assert.ok(directory.includes("data-pcc-product=\"atlas\""));
 assert.ok(directory.includes("chartsProductSite && emailMember && helix"));
 assert.ok(directory.includes('RENAISSANCE_WORKSPACES.helix+"?mode=paper"'));
 assert.ok(today.includes("VetoAccountMarketBrief"));
 assert.ok(today.includes("{decisionBrief}"));
 assert.ok(today.includes("{children}"));
});

test("Today responsive layout retains one account section control and bounded content",()=>{
 const read=p=>readFileSync(new URL("../src/components/charts/"+p,import.meta.url),"utf8");
 const css=read("veto-today-responsive.css"),today=read("veto-charts-member-command.tsx"),calendar=read("veto-today-calendar.tsx"),nav=read("veto-charts-global-nav.tsx");
 for(const marker of ["container: veto-today / inline-size","@media (max-width: 1024px)","@container veto-today (min-width: 560px)","@container veto-today (max-width: 340px)",".vc111-sidebar { display: none; }",".vi-member-select { display: grid;","overscroll-behavior: contain","env(safe-area-inset-bottom","@media (prefers-reduced-motion: reduce)"]){
  assert.ok(css.includes(marker),marker);
 }
 assert.ok(today.includes('import "./veto-today-responsive.css"'));
 assert.ok(today.includes("data-today-market-pulse"));
 assert.ok(calendar.includes('<ChevronDown size={15} aria-hidden="true"/>'));
 assert.ok(nav.includes('Today · Account'));
});
