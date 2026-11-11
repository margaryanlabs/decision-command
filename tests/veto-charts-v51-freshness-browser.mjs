import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = fileURLToPath(new URL("../", import.meta.url));
const request = JSON.parse(readFileSync(root + "tests/fixtures/charts-hyperliquid-request.json", "utf8"));
const btc = readFileSync(root + "tests/fixtures/charts-hyperliquid-btc-4h.json", "utf8");
const url = "http://127.0.0.1:4351";
const server = spawn(process.execPath, [
  root + "node_modules/vite/bin/vite.js", "preview", "--config", "review/charts/vite.config.ts",
  "--host", "127.0.0.1", "--port", "4351", "--strictPort",
], {cwd:root, stdio:["ignore","pipe","pipe"]});
let browser;
const errors=[];
server.stderr.on("data", value=>errors.push(String(value)));
try {
  let ready=false;
  for(let attempt=0;attempt<100;attempt++){
    try {ready=(await fetch(url)).ok;}catch{/* startup */}
    if(ready)break;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.ok(ready,"V51 native Vite preview did not start: "+errors.join(""));
  browser=await chromium.launch({
    executablePath:process.env.VETO_CHROMIUM_EXECUTABLE||undefined,
    headless:true,args:["--no-sandbox","--disable-dev-shm-usage"],
  });

  for(const width of [390,1440]){
    const context=await browser.newContext({
      viewport:{width,height:920},isMobile:width<700,hasTouch:width<700,reducedMotion:"reduce",
    });
    await context.addInitScript(clock=>{
      window.__v51Clock=clock;
      Date.now=()=>window.__v51Clock;
      localStorage.setItem("veto-locale","ru");
      localStorage.setItem("veto-terminal-v19-theme","dark");
      localStorage.setItem("veto-charts-workspace-v10",JSON.stringify({
        symbol:"BTC",interval:"4h",views:{"BTC:4h":{
          mode:"intelligence",layers:["levels","structure"],
          viewport:{count:84,endTime:null,futureBars:18},selectedId:null,
        }},
      }));
    },request.req.endTime);

    let connected=false,delayNextCatalog=false,metaRequests=0,candleRequests=0;
    const listings={
      universe:["BTC","ETH","SOL","DOGE"].map(name=>({name})),
    };
    const spot={
      tokens:[{index:0,name:"USDC"},{index:150,name:"HYPE"}],
      universe:[{index:107,tokens:[150,0]}],
    };
    await context.route("https://api.hyperliquid.xyz/info",async route=>{
      const body=route.request().postDataJSON();
      if(body?.type==="candleSnapshot"&&body.req.coin==="BTC"&&body.req.interval==="4h"){
        candleRequests++;
        return route.fulfill({contentType:"application/json",body:btc});
      }
      if(body?.type==="meta"||body?.type==="spotMeta"){
        if(body.type==="meta")metaRequests++;
        if(delayNextCatalog)await new Promise(resolve=>setTimeout(resolve,350));
        return connected
          ? route.fulfill({contentType:"application/json",
              body:JSON.stringify(body.type==="meta"?listings:spot)})
          : route.fulfill({status:503,body:"Simulated disconnected metadata"});
      }
      return route.fulfill({status:503,body:"Outside captured QA fixture"});
    });

    const page=await context.newPage();
    const failures=[];
    page.on("pageerror",e=>failures.push(e.message));
    await page.goto(url+"/veto-charts/");
    const summary=page.locator("[data-v43-market-picker] > summary");
    const chart=page.locator(".v10-chart");
    await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:15000});
    await page.waitForFunction(()=>document.querySelector(".v43-market-caption")
      ?.textContent?.includes("Каталог частично недоступен"),null,{timeout:15000});
    assert.equal(await summary.getAttribute("data-market-verified"),"false");
    const startingBars=await chart.getAttribute("data-bars");
    assert.ok(Number(startingBars)>0,"Real pinned BTC OHLCV remains present");

    // A REAL offline -> online transition within five seconds of startup
    // bypasses the previous V50 30s lockout, but is debounced thereafter.
    const originalMeta=metaRequests,originalCandles=candleRequests;
    connected=true;
    await page.evaluate(()=>{
      window.__v51Clock += 5_000;
      window.dispatchEvent(new Event("offline"));
      window.dispatchEvent(new Event("online"));
    });
    await page.waitForFunction(()=>document.querySelector(".v43-market-caption strong")
      ?.textContent?.trim()==="5 / 5",null,{timeout:15000});
    await page.waitForFunction(()=>document.querySelector("[data-v43-market-picker] > summary")
      ?.getAttribute("data-market-verified")==="true",null,{timeout:15000});
    assert.ok(metaRequests>originalMeta,"Fresh reconnect under 30s refreshes unverified markets");
    assert.ok(candleRequests>originalCandles,"Fast reconnect also refreshes real candles");
    assert.equal(await chart.getAttribute("data-bars"),startingBars);

    // A verified listing after 16 minutes must be rechecked, and the
    // old identity must become UNVERIFIED while the provider is pending.
    delayNextCatalog=true;
    const beforeTtlMeta=metaRequests,beforeTtlCandle=candleRequests;
    await page.evaluate(()=>{
      window.__v51Clock += 16*60_000;
      window.dispatchEvent(new Event("focus"));
    });
    await page.waitForFunction(()=>document.querySelector(".v43-market-caption")
      ?.textContent?.includes("Загрузка биржевого каталога"),null,{timeout:15000});
    assert.equal(await summary.getAttribute("data-market-verified"),"false",
      "15m expired exchange identity must be unverified while awaiting fresh metadata");
    await page.waitForFunction(()=>document.querySelector(".v43-market-caption strong")
      ?.textContent?.trim()==="5 / 5"&&
      document.querySelector("[data-v43-market-picker] > summary")
        ?.getAttribute("data-market-verified")==="true",null,{timeout:15000});
    assert.ok(metaRequests>beforeTtlMeta,"15m TTL refresh requires new exchange metadata");
    assert.ok(candleRequests>beforeTtlCandle,"Focused tab resamples honest source candles");
    assert.equal(await chart.getAttribute("data-bars"),startingBars);

    // Repeated focus/online signals from the same Android unlock must not
    // cause another network burst after a successful refresh.
    const afterMeta=metaRequests,afterCandles=candleRequests;
    await page.evaluate(()=>{
      window.dispatchEvent(new Event("focus"));
      window.dispatchEvent(new Event("online"));
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.waitForTimeout(200);
    assert.equal(metaRequests,afterMeta,"focus/online burst is still rate limited");
    assert.equal(candleRequests,afterCandles,"no duplicate OHLCV polling burst");
    assert.deepEqual(failures,[],"No React crashes while metadata expires and refreshes");
    console.log("PASS V51 "+width+"px: fast real reconnect, 15m TTL revalidation, no false market identity");
    await context.close();
  }
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
