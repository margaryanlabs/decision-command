import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root=fileURLToPath(new URL("../",import.meta.url));
const request=JSON.parse(readFileSync(root+"tests/fixtures/charts-hyperliquid-request.json","utf8"));
const btc=readFileSync(root+"tests/fixtures/charts-hyperliquid-btc-4h.json","utf8");
const url="http://127.0.0.1:4350";
const server=spawn(process.execPath,[root+"node_modules/vite/bin/vite.js","preview",
  "--config","review/charts/vite.config.ts","--host","127.0.0.1",
  "--port","4350","--strictPort"],{cwd:root,stdio:["ignore","pipe","pipe"]});
const errors=[];
server.stderr.on("data",v=>errors.push(String(v)));
let browser;
try {
  let ready=false;
  for(let i=0;i<90;i++){
    try{ready=(await fetch(url)).ok;}catch{ /* Vite starting */ }
    if(ready)break;
    await new Promise(r=>setTimeout(r,100));
  }
  assert.ok(ready,"Built V50 preview must exist: "+errors.join(""));
  browser=await chromium.launch({executablePath:process.env.VETO_CHROMIUM_EXECUTABLE||undefined,
    headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});

  for(const width of [390,1440]){
    const context=await browser.newContext({
      viewport:{width,height:920},
      hasTouch:width<700,isMobile:width<700,reducedMotion:"reduce",
    });
    await context.addInitScript(now=>{
      window.__v50Clock=now;
      Date.now=()=>window.__v50Clock;
      localStorage.setItem("veto-locale","ru");
      localStorage.setItem("veto-terminal-v19-theme","dark");
      localStorage.setItem("veto-charts-workspace-v10",JSON.stringify({
        symbol:"BTC",interval:"4h",views:{"BTC:4h":{
          mode:"intelligence",layers:["levels","structure"],
          viewport:{count:84,endTime:null,futureBars:18},selectedId:null,
        }},
      }));
    },request.req.endTime);
    let recovered=false,metaRequests=0,candleRequests=0;
    await context.route("https://api.hyperliquid.xyz/info",route=>{
      const body=route.request().postDataJSON();
      if(body?.type==="meta"){
        metaRequests++;
        return recovered
          ? route.fulfill({contentType:"application/json",body:JSON.stringify({
              universe:["BTC","ETH","SOL","DOGE"].map(name=>({name})),
            })})
          : route.fulfill({status:503,body:"Meta temporarily unavailable"});
      }
      if(body?.type==="spotMeta"){
        return recovered
          ? route.fulfill({contentType:"application/json",body:JSON.stringify({
              tokens:[{index:0,name:"USDC"},{index:150,name:"HYPE"}],
              universe:[{index:107,tokens:[150,0]}],
            })})
          : route.fulfill({status:503,body:"Spot meta temporarily unavailable"});
      }
      if(body?.type==="candleSnapshot"&&body.req.coin==="BTC"&&body.req.interval==="4h"){
        candleRequests++;
        return route.fulfill({contentType:"application/json",body:btc});
      }
      return route.fulfill({status:503,body:"Outside captured market fixture"});
    });

    const page=await context.newPage();
    const pageErrors=[];
    page.on("pageerror",e=>pageErrors.push(e.message));
    await page.goto(url+"/veto-charts/");
    await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:14000});
    const chart=page.locator(".v10-chart");
    const recordedBars=await chart.getAttribute("data-bars");
    assert.ok(Number(recordedBars)>0,"BTC contains actual captured exchange bars");
    const picker=page.locator("[data-v43-market-picker]");
    await page.waitForFunction(()=>document.querySelector(".v43-market-caption")
      ?.textContent?.includes("Каталог частично недоступен"),null,{timeout:12000});
    assert.equal(await picker.locator("summary").getAttribute("data-market-verified"),"false",
      "Fallback BTC must not be falsely described as verified listing");
    await picker.locator("summary").click();
    const warning=picker.locator(".v43-market-warning");
    await warning.waitFor({state:"visible"});
    assert.match(await warning.innerText(),/не подтверждён полностью/i);
    const retry=warning.locator(".v50-catalog-retry");
    assert.equal(await retry.isVisible(),true);
    const retryHeight=await retry.evaluate(e=>e.getBoundingClientRect().height);
    assert.ok(retryHeight>=38,"Retry must be an accessible touch target");

    // Recovery path 1: explicit user retry after provider returns.
    recovered=true;
    await retry.click();
    await page.waitForFunction(()=>document.querySelector(".v43-market-caption strong")
      ?.textContent?.trim()==="5 / 5",null,{timeout:12000});
    assert.equal(await picker.locator("summary").getAttribute("data-market-verified"),"true");
    assert.equal(await warning.isVisible(),false);
    assert.equal(await chart.getAttribute("data-bars"),recordedBars,
      "Metadata recovery must never change actual chart candles");
    assert.ok(metaRequests>=2,"Manual Retry must call live provider metadata");

    // Recovery path 2: tab returns online after a failed source. It must
    // revalidate both catalog and candles without a 60s blind wait.
    recovered=false;
    await page.reload();
    await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:14000});
    await page.waitForFunction(()=>document.querySelector(".v43-market-caption")
      ?.textContent?.includes("Каталог частично недоступен"),null,{timeout:12000});
    const beforeMeta=metaRequests,beforeCandles=candleRequests;
    recovered=true;
    const resumedCandles=page.waitForRequest(req=>{
      if(!req.url().endsWith("/info")) return false;
      try {return req.postDataJSON()?.type==="candleSnapshot";}catch{return false;}
    },{timeout:12000});
    await page.evaluate(()=>{
      window.__v50Clock+=31_000;
      window.dispatchEvent(new Event("online"));
    });
    await resumedCandles;
    await page.waitForFunction(()=>document.querySelector(".v43-market-caption strong")
      ?.textContent?.trim()==="5 / 5",null,{timeout:12000});
    await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:12000});
    await page.waitForTimeout(200);
    assert.ok(metaRequests>beforeMeta,"Online recovery must refresh failed catalog");
    assert.ok(candleRequests>beforeCandles,"Online recovery must re-fetch genuine candles");
    assert.equal(await chart.getAttribute("data-bars"),recordedBars);
    assert.equal(await picker.locator("summary").getAttribute("data-market-verified"),"true");

    // The same unlock can emit focus + online + visibility in a burst.
    // The reconnect throttle must not cause multiple provider requests.
    const metaAfter=metaRequests, candlesAfter=candleRequests;
    await page.evaluate(()=>{
      window.dispatchEvent(new Event("focus"));
      window.dispatchEvent(new Event("online"));
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.waitForTimeout(300);
    assert.equal(metaRequests,metaAfter,"Reconnect burst must be rate limited");
    assert.equal(candleRequests,candlesAfter,"Reconnect burst must not duplicate OHLCV");
    assert.deepEqual(pageErrors,[],"V50 must not crash during offline/reconnect");
    console.log("PASS V50 "+width+"px: degraded -> manual retry -> online recovery; no fabricated data");
    await context.close();
  }
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
