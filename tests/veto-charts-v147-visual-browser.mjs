/**
 * Capture REAL VETO Charts UI from its built Vite artifact, not a concept mock.
 * Uses a previously captured Hyperliquid candle fixture, not invented prices.
 * This is visual QA evidence, not live-market or physical-device certification.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root=fileURLToPath(new URL("../",import.meta.url));
const port=4477;
const origin="http://127.0.0.1:"+port;
const screenshots="artifacts/charts-v147-visual";
mkdirSync(screenshots,{recursive:true});
const captured=JSON.parse(readFileSync(root+"tests/fixtures/charts-hyperliquid-request.json","utf8")).req.endTime;
const realObservedCandles=readFileSync(root+"tests/fixtures/charts-hyperliquid-btc-4h.json","utf8");
const server=spawn(process.execPath,[
  root+"node_modules/vite/bin/vite.js", "preview",
  "--config", "review/charts/vite.config.ts",
  "--host", "127.0.0.1", "--port", String(port), "--strictPort",
],{cwd:root,stdio:["ignore","pipe","pipe"]});
const logs=[];
server.stderr.on("data",buf=>logs.push(String(buf).slice(-1000)));
let browser;
async function waitForServer(){
  for(let n=0;n<120;n++){
    if(server.exitCode!==null)throw Error("Preview exited: "+logs.join("").slice(-1800));
    try{if((await fetch(origin+"/")).ok)return;}catch{}
    await new Promise(resolve=>setTimeout(resolve,200));
  }
  throw Error("Built VETO Charts preview unavailable: "+logs.join("").slice(-1800));
}
try {
  await waitForServer();
  browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
  for(const spec of [
    {name:"desktop-1440",width:1440,height:900,touch:false},
    {name:"phone-390",width:390,height:844,touch:true},
    {name:"fold-inner-829",width:829,height:690,touch:true},
  ]){
    const context=await browser.newContext({
      viewport:{width:spec.width,height:spec.height},
      hasTouch:spec.touch,isMobile:spec.touch,
      deviceScaleFactor:1,locale:"ru-RU",reducedMotion:"reduce",
    });
    await context.route("https://api.hyperliquid.xyz/info",route=>{
      let payload;
      try{payload=route.request().postDataJSON();}catch{
        return route.fulfill({status:400,body:"QA invalid request"});
      }
      if(payload?.type==="candleSnapshot"&&payload.req?.coin==="BTC"&&payload.req?.interval==="4h")
        return route.fulfill({status:200,contentType:"application/json",body:realObservedCandles});
      return route.fulfill({status:503,body:"QA fixture not available for this instrument"});
    });
    const page=await context.newPage();
    const exceptions=[];
    page.on("pageerror",err=>exceptions.push(err.message));
    await page.addInitScript(now=>{
      Date.now=()=>now;
      localStorage.setItem("veto-locale","ru");
    },captured);

    await page.goto(origin+"/",{waitUntil:"domcontentloaded"});
    await page.locator('[data-v86-landing="true"]').waitFor({timeout:20000});
    assert.equal(await page.locator('[data-veto-charts-glass="true"]').count(),1,"Charts skin root marker absent");
    const landingCard=page.locator(".vc86-card").first();
    await landingCard.waitFor({timeout:15000});
    const cardStyle=await landingCard.evaluate(node=>({
      background:getComputedStyle(node).backgroundImage,
      blur:getComputedStyle(node).backdropFilter,
    }));
    assert.match(cardStyle.background,/gradient/,"real landing cards should be premium chrome");
    if(spec.touch)assert.equal(cardStyle.blur,"none","touch devices should not blur cards");
    await page.screenshot({path:screenshots+"/"+spec.name+"-landing.png"});

    await page.goto(origin+"/veto-charts/",{waitUntil:"domcontentloaded"});
    await page.locator("svg.v10-chart").waitFor({state:"visible",timeout:25000});
    await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:18000});
    const chart=page.locator("svg.v10-chart");
    assert.ok(Number(await chart.getAttribute("data-bars"))>=20,"observed candles unavailable");
    assert.equal(await chart.getAttribute("data-v19-chart-theme"),"dark");
    const header=page.locator(".v18-header");
    await header.waitFor({state:"visible",timeout:15000});
    const headerStyle=await header.evaluate(node=>({
      background:getComputedStyle(node).backgroundImage,
      blur:getComputedStyle(node).backdropFilter,
    }));
    assert.match(headerStyle.background,/gradient/,"existing VETO header lacks glass styling");
    if(spec.touch)assert.equal(headerStyle.blur,"none","Fold/phone must not pay the blur cost");
    const box=await chart.boundingBox();
    assert.ok(box&&box.width>150&&box.x>=-3&&box.x+box.width<=spec.width+4,
      "chart was pushed out of the original terminal layout");
    await page.screenshot({path:screenshots+"/"+spec.name+"-terminal.png"});
    assert.deepEqual(exceptions,[],"Unexpected VETO JS error at "+spec.name);
    console.log("VISUAL QA PASS",spec.name,{
      chartWidth:Math.round(box.width),bars:await chart.getAttribute("data-bars"),
      headerBlur:headerStyle.blur,landingBlur:cardStyle.blur,
    });
    await context.close();
  }
  console.log("REAL UI EVIDENCE: six screenshots in "+screenshots);
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
