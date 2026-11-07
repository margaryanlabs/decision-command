import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root=fileURLToPath(new URL("../",import.meta.url));
const fixture=JSON.parse(readFileSync(root+"tests/fixtures/charts-hyperliquid-request.json","utf8"));
const btc=readFileSync(root+"tests/fixtures/charts-hyperliquid-btc-4h.json","utf8");
const address="http://127.0.0.1:4353";
const server=spawn(process.execPath,[root+"node_modules/vite/bin/vite.js","preview",
  "--config","review/charts/vite.config.ts","--host","127.0.0.1",
  "--port","4353","--strictPort"],{cwd:root,stdio:["ignore","pipe","pipe"]});
let browser;const stderr=[];
server.stderr.on("data",v=>stderr.push(String(v)));
try {
  let ready=false;
  for(let i=0;i<100;i++){
    try{ready=(await fetch(address)).ok}catch{}
    if(ready)break;
    await new Promise(r=>setTimeout(r,100));
  }
  assert.ok(ready,"V53 preview server unavailable "+stderr.join(""));
  browser=await chromium.launch({executablePath:process.env.VETO_CHROMIUM_EXECUTABLE||undefined,
    headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
  for(const width of [390,1440]){
    const context=await browser.newContext({
      viewport:{width,height:920},isMobile:width<700,hasTouch:width<700,
      reducedMotion:"reduce",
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
    },fixture.req.endTime);
    let quotePrice="2500",quoteRequests=0,candles=0,broken=false;
    await context.route("https://api.hyperliquid.xyz/info",route=>{
      const body=route.request().postDataJSON();
      if(body?.type==="allMids"){
        quoteRequests++;
        return route.fulfill(broken?{status:503,body:"mid service interrupted"}:
          {contentType:"application/json",body:JSON.stringify({BTC:quotePrice,ETH:"1234"})});
      }
      if(body?.type==="meta")return route.fulfill({contentType:"application/json",
        body:JSON.stringify({universe:["BTC","ETH","SOL"].map(name=>({name}))})});
      if(body?.type==="spotMeta")return route.fulfill({contentType:"application/json",
        body:JSON.stringify({tokens:[],universe:[]})});
      if(body?.type==="candleSnapshot"&&body.req.coin==="BTC"&&body.req.interval==="4h"){
        candles++;return route.fulfill({contentType:"application/json",body:btc});
      }
      return route.fulfill({status:503,body:"Outside pinned candle/mid fixture"});
    });
    const page=await context.newPage();
    const failures=[];page.on("pageerror",e=>failures.push(e.message));
    await page.goto(address+"/");
    const plot=page.locator(".v10-chart");
    await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:14000});
    const originalBars=await plot.getAttribute("data-bars");
    assert.ok(Number(originalBars)>40&&candles>0);
    const price=page.locator("[data-v18-last-price]");
    await page.locator('[data-v53-quote-kind="MID"]').waitFor({timeout:14000});
    assert.match(await price.innerText(),/2,500/);
    assert.equal(await price.getAttribute("data-v53-movement"),"flat");
    const first=quoteRequests;
    quotePrice="2512.5";
    await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
    await page.waitForFunction(()=>document.querySelector("[data-v18-last-price]")
      ?.getAttribute("data-v53-movement")==="up",null,{timeout:8000});
    assert.ok(quoteRequests>first);
    assert.match(await price.innerText(),/2,512\.5/);
    assert.match(await price.locator(".v53-price-arrow").innerText(),/↗/);
    quotePrice="2488";
    await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
    await page.waitForFunction(()=>document.querySelector("[data-v18-last-price]")
      ?.getAttribute("data-v53-movement")==="down",null,{timeout:8000});
    assert.match(await price.innerText(),/2,488/);
    assert.match(await price.locator(".v53-price-arrow").innerText(),/↘/);
    broken=true;
    await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
    await page.locator('[data-v53-quote-kind="CLOSED"]').waitFor({timeout:8000});
    assert.equal(await price.getAttribute("data-v53-mid-state"),"unavailable");
    assert.match(await page.locator(".v53-price-origin").innerText(),/Закрытая свеча/);
    assert.equal(await plot.getAttribute("data-bars"),originalBars,
      "mid updates must never move the closed candle feed");

    await page.locator(".v52-market-read-action").click();
    const guide=page.locator("[data-v53-trade-guide]");
    await guide.waitFor({state:"visible"});
    // Real mobile analyst panel is a half-height scrolling dialog with a
    // sticky title and a fixed dock. Scroll the actual element to the center
    // and use an ordinary, non-forced pointer click.
    const guideSummary=guide.locator("summary");
    await guideSummary.evaluate(el=>el.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"}));
    await guideSummary.click({timeout:8000});
    await guide.getByText("РАСЧИТАТЬ РИСК ДО ВХОДА").waitFor({state:"visible"});
    const guideText=await guide.innerText();
    assert.match(guideText,/два будущих последовательных закрытия|Подтверждение недоступно/);
    assert.match(guideText,/Размер позиции/);
    assert.match(guideText,/проскальзывание/);
    assert.match(guideText,/не персональная рекомендация/);
    assert.deepEqual(failures,[]);
    console.log("PASS V53 "+width+"px: actual mids up/down, fail-closed source and conditional trade plan");
    await context.close();
  }
}finally{
  await browser?.close();server.kill("SIGTERM");
}
