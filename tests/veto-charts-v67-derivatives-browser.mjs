import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

const root=fileURLToPath(new URL("../",import.meta.url));
const fixture=JSON.parse(readFileSync(root+"tests/fixtures/charts-hyperliquid-request.json","utf8"));
const btc=readFileSync(root+"tests/fixtures/charts-hyperliquid-btc-4h.json","utf8");
const url="http://127.0.0.1:4397";
const server=spawn(process.execPath,[root+"node_modules/vite/bin/vite.js","preview",
  "--config","review/charts/vite.config.ts","--host","127.0.0.1",
  "--port","4397","--strictPort"],{cwd:root,stdio:["ignore","pipe","pipe"]});
let browser;
const stderr=[];server.stderr.on("data",v=>stderr.push(String(v)));
try{
  let ready=false;
  for(let i=0;i<100;i++){
    try{ready=(await fetch(url)).ok;}catch{}
    if(ready)break;
    await new Promise(r=>setTimeout(r,100));
  }
  assert.ok(ready,"V67 source-pinned build missing "+stderr.join(""));
  browser=await chromium.launch({executablePath:process.env.VETO_CHROMIUM_EXECUTABLE||undefined,
    headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
  for(const width of [390,1440]){
    const ctx=await browser.newContext({viewport:{width,height:900},
      isMobile:width<700,hasTouch:width<700,reducedMotion:"reduce"});
    await ctx.addInitScript(clock=>{
      Date.now=()=>clock;
      localStorage.setItem("veto-locale","ru");
      localStorage.setItem("veto-terminal-v19-theme","dark");
      localStorage.setItem("veto-charts-workspace-v10",JSON.stringify({
        symbol:"BTC",interval:"4h",views:{"BTC:4h":{
          mode:"intelligence",layers:["levels","structure"],
          viewport:{count:48,endTime:null,futureBars:8},selectedId:null}},
      }));
      class FakeSocket{
        readyState=0;onopen=null;onmessage=null;onclose=null;onerror=null;
        constructor(){setTimeout(()=>{this.readyState=1;this.onopen?.({});},0);}
        send(){}close(){this.readyState=3;this.onclose?.({code:1000});}
      }
      window.WebSocket=FakeSocket;
    },fixture.req.endTime);
    let crossVenueRequests=0;
    await ctx.route(/fapi\.binance\.com|api\.bybit\.com/,route=>{
      crossVenueRequests++;return route.abort();
    });
    await ctx.route("**/api/charts-derivatives?symbol=BTC",route=>
      route.fulfill({status:503,contentType:"application/json",body:"{}"}));
    await ctx.route("https://api.hyperliquid.xyz/info",route=>{
      const data=route.request().postDataJSON();
      if(data?.type==="meta")return route.fulfill({contentType:"application/json",
        body:JSON.stringify({universe:["BTC","ETH","SOL"].map(name=>({name}))})});
      if(data?.type==="spotMeta")return route.fulfill({contentType:"application/json",
        body:JSON.stringify({tokens:[],universe:[]})});
      if(data?.type==="candleSnapshot" && data.req.coin==="BTC" && data.req.interval==="4h")
        return route.fulfill({contentType:"application/json",body:btc});
      if(data?.type==="metaAndAssetCtxs")
        return route.fulfill({contentType:"application/json",
          body:JSON.stringify([{universe:[{name:"BTC"},{name:"ETH"},{name:"SOL"}]},[
            {markPx:"2500",openInterest:"120",funding:"0.00001"},
            {markPx:"1500",openInterest:"2",funding:"0"},
            {markPx:"100",openInterest:"5",funding:"0"},
          ]])});
      if(data?.type==="allMids")return route.fulfill({contentType:"application/json",
        body:JSON.stringify({BTC:"2500",ETH:"1500",SOL:"100"})});
      return route.fulfill({status:503,body:"No recorded market source"});
    });
    const page=await ctx.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(url+"/");
    await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:14000});
    const chart=page.locator(".v10-chart"),bars=await chart.getAttribute("data-bars");
    const rail=page.locator("[data-v54-live-market]");
    await rail.locator(".v54-expand").click();
    await rail.getByRole("button",{name:"Деривативы"}).click();
    const panel=page.locator("[data-v67-derivatives]");
    await panel.waitFor({state:"visible",timeout:10000});
    await page.waitForFunction(()=>
      document.querySelector("[data-v67-derivatives]")?.getAttribute("data-v67-evidence-state")==="PARTIAL",
      null,{timeout:12000});
    assert.match(await panel.innerText(),/Hyperliquid/);
    await panel.locator(".v67-derivatives-sources").first().locator("summary").click();
    assert.match(await panel.innerText(),/Binance, Bybit/);
    assert.match(await panel.innerText(),/300\.00K/);
    assert.equal(crossVenueRequests,0,"no third-party cross-venue browser calls");
    await page.evaluate(()=>window.dispatchEvent(new Event("offline")));
    await page.waitForFunction(()=>document.querySelector("[data-v67-derivatives]")?.getAttribute("data-v67-evidence-state")==="UNAVAILABLE");
    assert.match(await panel.innerText(),/Восстанавливаем поток деривативов/);
    assert.equal(await chart.getAttribute("data-bars"),bars,"derivatives never mutate OHLCV");
    const box=await panel.boundingBox();
    assert.ok(box && box.x>=0 && box.x+box.width<=width+3,"phone panel remains within viewport");
    assert.deepEqual(errors,[]);
    console.log("PASS V67 "+width+"px: Hyperliquid-only fallback; missing venues visible; chart unchanged");
    await ctx.close();
  }
} finally {await browser?.close();server.kill("SIGTERM");}
