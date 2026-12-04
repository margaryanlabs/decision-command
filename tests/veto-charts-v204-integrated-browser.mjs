#!/usr/bin/env node
/**
 * V204: end-to-end browser acceptance against the REAL built React
 * /veto-charts route. Never serve a mock DOM or mock successful trading.
 *
 * Inputs are captured historical Hyperliquid candle fixtures, with a pinned
 * clock. MID is intentionally unavailable. No API keys, account or orders.
 */
import assert from "node:assert/strict";
import {execFileSync,spawn} from "node:child_process";
import {mkdir,writeFile} from "node:fs/promises";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";
import {classifyV205QaRequest} from "./helpers/veto-charts-v205-qa-network-policy.mjs";

const root=fileURLToPath(new URL("../",import.meta.url));
const exactSha=execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim();
assert.match(exactSha,/^[0-9a-f]{40}$/,"browser QA must be bound to an exact Git commit");
const address="http://127.0.0.1:4474";
const recorded=JSON.parse(readFileSync(root+"tests/fixtures/charts-hyperliquid-request.json","utf8"));
const candleData=readFileSync(root+"tests/fixtures/charts-hyperliquid-btc-4h.json","utf8");
const candleRows=JSON.parse(candleData);
const outputDir=new URL("../docs/charts-v204-qa/screenshots/",import.meta.url);
const receiptPath=new URL("../docs/charts-v204-qa/browser-results.json",import.meta.url);
const widths=[320,390,430,700,701,820,1440];
const outcomes=[];
const server=spawn(process.execPath,[
  root+"node_modules/vite/bin/vite.js","preview",
  "--config","review/charts/vite.config.ts",
  "--host","127.0.0.1","--port","4474","--strictPort",
],{cwd:root,stdio:["ignore","pipe","pipe"]});
const stderr=[];
server.stderr.on("data",buf=>stderr.push(String(buf)));
let browser;
await mkdir(outputDir,{recursive:true});
try {
  let ready=false;
  for(let i=0;i<120;i++){
    if(server.exitCode!==null)break;
    try{ready=(await fetch(address+"/")).ok}catch{}
    if(ready)break;
    await new Promise(done=>setTimeout(done,100));
  }
  assert.ok(ready,"V204 real built React preview not ready: "+stderr.join("").slice(-1200));
  browser=await chromium.launch({
    executablePath:process.env.VETO_CHROMIUM_EXECUTABLE||undefined,
    headless:true,args:["--no-sandbox","--disable-dev-shm-usage"],
  });
  for(const width of widths){
    const mobile=width<=700;
    const context=await browser.newContext({
      viewport:{width,height:900},
      isMobile:mobile,hasTouch:mobile,
      reducedMotion:"reduce",locale:"ru-RU",
      // Prevent service-worker interception from bypassing the QA request gate.
      serviceWorkers:"block",
    });
    await context.addInitScript(clock=>{
      Date.now=()=>clock;
      localStorage.setItem("veto-locale","ru");
      localStorage.setItem("veto-terminal-v19-theme","dark");
      localStorage.setItem("veto-charts-workspace-v10",JSON.stringify({
        symbol:"BTC",interval:"4h",views:{"BTC:4h":{
          mode:"intelligence",layers:["levels","structure"],
          viewport:{count:48,endTime:null,futureBars:0},selectedId:null,
        }},
      }));
    },recorded.req.endTime);
    // Real recorded bars, deliberately failed MID. A status-ready closed
    // candle must NEVER be relabeled as a live exchange execution price.
    // V205: route EVERY request through a fail-closed allowlist. Nothing
    // except this local build and the exact pinned public info endpoint can
    // leave the browser. No Supabase, billing, live orders or unknown feeds.
    const blockedExternal=[];
    const fixtureCalls={candles:0,mid:0,otherInfo:0,binanceSpot:0,binanceUsdm:0,marketStream:0};
    // The real V54 market strip opens this exact public Hyperliquid socket.
    // Route it as a locally unavailable stream. Unknown WebSockets still
    // count as forbidden egress and block QA; no live data is invented.
    await context.routeWebSocket("**/*",socket=>{
      const url=socket.url();
      const policy=classifyV205QaRequest(url,"WEBSOCKET",address);
      if(policy==="FIXTURE_UNAVAILABLE"){
        fixtureCalls.marketStream++;
        return socket.close();
      }
      blockedExternal.push({host:new URL(url).hostname,method:"WEBSOCKET"});
      socket.close();
    });
    await context.route("**/*",route=>{
      const requestUrl=route.request().url();
      const requestMethod=route.request().method();
      const policy=classifyV205QaRequest(requestUrl,requestMethod,address);
      if(policy==="LOCAL")return route.continue();
      if(policy==="FIXTURE_UNAVAILABLE"){
        // These two optional catalog lookups are initiated unconditionally
        // by the real Charts app. Simulate an honest unavailable source:
        // never forward to Binance and never advertise a successful listing.
        const host=new URL(requestUrl).hostname;
        if(host==="data-api.binance.vision")fixtureCalls.binanceSpot++;
        else fixtureCalls.binanceUsdm++;
        return route.fulfill({
          status:503,contentType:"application/json",
          body:JSON.stringify({code:"FIXTURE_SOURCE_UNAVAILABLE"}),
        });
      }
      if(policy!=="FIXTURE_ONLY"){
        const url=new URL(requestUrl);
        const knownPresentationAsset=requestMethod==="GET"&&(
          url.href==="https://telegram.org/js/telegram-web-app.js"||
          (url.origin==="https://api.iconify.design"&&url.pathname.startsWith("/cryptocurrency-color/"))
        );
        if(!knownPresentationAsset)blockedExternal.push({host:url.hostname,method:requestMethod});
        return route.abort("blockedbyclient");
      }
      let request;
      try{request=route.request().postDataJSON()}catch{
        return route.fulfill({status:400,body:"Invalid fixture request"});
      }
      if(request?.type==="meta"){fixtureCalls.otherInfo++;return route.fulfill({
        contentType:"application/json",
        body:JSON.stringify({universe:["BTC","ETH","SOL"].map(name=>({name}))}),
      });}
      if(request?.type==="spotMeta"){fixtureCalls.otherInfo++;return route.fulfill({
        contentType:"application/json",body:JSON.stringify({tokens:[],universe:[]}),
      });}
      if(request?.type==="allMids"){
        fixtureCalls.mid++;
        return route.fulfill({
        status:503,body:"MID deliberately unavailable in V204 replay fixture",
        });
      }
      if(request?.type==="candleSnapshot" && request.req?.coin==="BTC" &&
         request.req?.interval==="4h"){
        fixtureCalls.candles++;
        return route.fulfill({contentType:"application/json",body:candleData});
      }
      return route.fulfill({status:503,body:"Outside recorded historical fixture"});
    });
    const page=await context.newPage();
    const exceptions=[];
    page.on("pageerror",error=>exceptions.push(error.message));
    try {
      const response=await page.goto(address+"/veto-charts/",{
        waitUntil:"domcontentloaded",timeout:30000,
      });
      assert.equal(response?.status(),200,"real Charts route must respond 200");
      const chart=page.locator("svg.v10-chart");
      await chart.waitFor({state:"visible",timeout:20000});
      await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:20000});
      const bars=Number(await chart.getAttribute("data-bars"));
      const last=Number(await chart.getAttribute("data-end"));
      assert.ok(bars>=20,"actual chart must render observed closed bars");
      assert.ok(candleRows.some(row=>row.T===last&&row.T<=recorded.req.endTime),
        "chart must render a real closed fixture candle, never an invented future bar");
      const chartBox=await chart.boundingBox();
      assert.ok(chartBox && chartBox.width>170 && chartBox.x>=-3 &&
        chartBox.x+chartBox.width<=width+3,"chart fits phone without lateral clipping");
      const ohlc=await page.locator(".v10-ohlcv:not(.v10-forming-ohlcv)").boundingBox();
      const lensBox=await page.locator(".v17-lens-trigger").boundingBox();
      const hudBox=await page.locator(".v137-chart-hud > summary").boundingBox();
      assert.ok(ohlc&&lensBox&&hudBox);
      assert.ok(lensBox.y+lensBox.height<=ohlc.y+1 && hudBox.y+hudBox.height<=ohlc.y+1,
        "chart controls must leave the OHLC row fully visible");
      if(width===700||width===701){
        assert.equal(await page.locator(".v17-decision-layout").isVisible(),false,
          "the unfolded narrow viewport keeps the chart and decision stacked");
      }
      if(width===820){
        const layout=page.locator(".v17-decision-layout");
        await layout.click();
        const canvas=await page.locator(".v17-price-canvas").boundingBox();
        const decision=await page.locator(".v18-insight").boundingBox();
        assert.ok(canvas&&decision&&decision.x>=canvas.x+canvas.width,
          "decision panel sits beside the chart at unfolded width");
        assert.ok(decision.x+decision.width<=width+1,"side panel fits without horizontal overflow");
        await layout.click();
      }
      const quote=page.locator('[data-v18-last-price]');
      await quote.waitFor();
      await page.locator('[data-v53-quote-kind="CLOSED"]').waitFor({timeout:12000});
      assert.equal(await quote.getAttribute("data-v53-mid-state"),"unavailable",
        "failed MID cannot be advertised as fresh");
      assert.ok(await page.locator(".v53-price-origin").innerText(),
        "price source provenance must be visible");
      if(mobile){
        const lensTrigger=page.locator(".v17-lens-trigger");
        const modeTrigger=page.locator("[data-v60-mode-trigger]");
        const moreTrigger=page.locator("[data-v198-mobile-tools] > button");
        const hud=page.locator(".v137-chart-hud");
        await lensTrigger.waitFor({state:"visible"});
        await hud.waitFor({state:"visible"});
        await moreTrigger.waitFor({state:"visible"});
        assert.equal(await page.locator(
          'button[data-v198-desktop-secondary="history"]').isVisible(),false,
          "mobile toolbar must not expose the redundant fifth row of commands");
        assert.ok((await lensTrigger.boundingBox())?.height>=42);
        assert.ok((await moreTrigger.boundingBox())?.height>=44);
        // Original V197 regression: the CLOSED Lens button must itself
        // receive pointer touches rather than sending them to the SVG.
        await lensTrigger.tap();
        await page.locator(".v17-lens-explanation").waitFor({state:"visible"});
        assert.equal(await lensTrigger.getAttribute("aria-expanded"),"true");
        await modeTrigger.tap();
        await page.locator(".v60-mode-menu").waitFor({state:"visible"});
        await page.waitForFunction(()=>
          document.querySelector("[data-veto-lens]")?.getAttribute("data-v46-lens-state")==="closed");
        assert.equal(await modeTrigger.getAttribute("aria-expanded"),"true");
        // Switching from Mode to More must leave only ONE active sheet.
        await moreTrigger.tap();
        const moreMenu=page.locator('[data-v198-more-menu]');
        await moreMenu.waitFor({state:"visible"});
        assert.equal(await modeTrigger.getAttribute("aria-expanded"),"false");
        assert.equal(await moreTrigger.getAttribute("aria-expanded"),"true");
        assert.equal(await moreMenu.locator("button[data-v198-action]").count(),3);
        await moreMenu.locator('[data-v198-action="history"]').tap();
        await page.locator(".v10-timeline.expanded").waitFor({state:"visible"});
        assert.equal(await moreTrigger.getAttribute("aria-expanded"),"false");
        // Lens retires Time Machine immediately; opening Decision then
        // retires Lens, without resetting chart bars or viewport.
        await lensTrigger.tap();
        await page.waitForFunction(()=>
          !document.querySelector(".v10-timeline")?.classList.contains("expanded"));
        await page.locator(".v17-lens-explanation").waitFor({state:"visible"});
        await hud.locator(":scope > summary").tap();
        await page.waitForFunction(()=>
          !!document.querySelector(".v137-chart-hud")?.open &&
          document.querySelector("[data-veto-lens]")?.getAttribute("data-v46-lens-state")==="closed");
        assert.equal(await hud.getAttribute("data-v196-decision-readout"),"conditional-only");
        assert.equal(await hud.locator("[data-v196-check]").count(),4);
        assert.match(await hud.innerText(),/WAIT|NO TRADE/);
        await hud.locator(".v196-hud-close").tap();
        assert.equal(await hud.getAttribute("open"),null);
        assert.equal(await chart.getAttribute("data-end"),String(last),
          "opening research panels must not move the closed candle viewport");
        // Escape must close Mode and put keyboard focus back on its trigger.
        await modeTrigger.tap();
        await page.keyboard.press("Escape");
        assert.equal(await modeTrigger.getAttribute("aria-expanded"),"false");
        assert.equal(await modeTrigger.evaluate(el=>document.activeElement===el),true);
        // Clean/Smart are presentation-only; no source mutation on switch.
        await modeTrigger.tap();
        await page.locator('[data-v60-option="clean"]').tap();
        assert.equal(await page.locator("[data-v60-display-mode]").getAttribute("data-v60-display-mode"),"clean");
        await modeTrigger.tap();
        await page.locator('[data-v60-option="smart"]').tap();
        assert.equal(await page.locator("[data-v60-display-mode]").getAttribute("data-v60-display-mode"),"smart");
        assert.equal(await chart.getAttribute("data-end"),String(last));
      }else{
        assert.equal(await page.locator("[data-v198-mobile-tools]").isVisible(),false);
        assert.equal(await page.locator('button[data-v198-desktop-secondary="history"]').isVisible(),true);
        const mode=page.locator("[data-v60-mode-trigger]");
        await mode.click();
        await page.keyboard.press("Escape");
        assert.equal(await mode.getAttribute("aria-expanded"),"false");
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),
        false,`horizontal overflow on ${width}px`);
      assert.ok(fixtureCalls.candles>0,"the chart must actually consume recorded OHLCV");
      assert.ok(fixtureCalls.mid>0,"the MID outage must actually be exercised");
      assert.ok(fixtureCalls.binanceSpot>0 && fixtureCalls.binanceUsdm>0,
        "optional Binance source outages must be handled locally, not leaked to the network");
      assert.ok(fixtureCalls.marketStream>0,
        "the real V54 market strip's known public stream must be observed as unavailable");
      // Offline market stream must NEVER become a LIVE executions/L2 signal.
      const stream=page.locator("[data-v54-live-market] .v54-indicator");
      await stream.waitFor({state:"attached",timeout:12000});
      assert.notEqual((await stream.innerText()).trim(),"LIVE",
        "a closed fixture-only socket cannot certify live trades and order book");
      assert.deepEqual(blockedExternal,[],
        "no unmocked external browser egress is allowed in source-pinned QA");
      assert.deepEqual(exceptions,[],"uncaught React errors on integrated Charts");
      await page.screenshot({path:fileURLToPath(new URL(`v204-charts-${width}.png`,outputDir)),
        animations:"disabled",fullPage:false});
      outcomes.push({width,status:"PASS",bars,last,source:"RECORDED_CLOSED_OHLCV",mid:"UNAVAILABLE",fixtureCalls:{...fixtureCalls},blockedExternalCount:0});
      console.log(`PASS V204 integrated React /veto-charts/ ${width}px`);
    }catch(error){
      outcomes.push({width,status:"FAIL",reason:String(error).slice(0,1000),fixtureCalls:{...fixtureCalls},blockedExternal:blockedExternal.slice(0,20)});
      try{await page.screenshot({
        path:fileURLToPath(new URL(`v204-error-${width}.png`,outputDir)),
        animations:"disabled",fullPage:false,
      });}catch{}
      throw error;
    }finally{
      await context.close();
    }
  }
}finally{
  await browser?.close();
  server.kill("SIGTERM");
  await writeFile(receiptPath,JSON.stringify({
    schemaVersion:1,artifact:"V204_ACTUAL_REACT_CHART_QA",
    sourceSha:exactSha,eventSha:process.env.GITHUB_SHA??null,
    productionCertified:false,
    method:"BUILT_REACT_ROUTE_RECORDED_CLOSED_CANDLES",
    results:outcomes,
  },null,2)+"\n");
}
assert.equal(outcomes.length,widths.length,"all target viewports must execute");
console.log("V204 real React chart browser acceptance: "+outcomes.length+"/"+widths.length);
