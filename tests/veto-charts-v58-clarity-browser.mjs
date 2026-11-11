import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

const root=fileURLToPath(new URL("../",import.meta.url));
const fixture=JSON.parse(readFileSync(root+"tests/fixtures/charts-hyperliquid-request.json","utf8"));
const btc=readFileSync(root+"tests/fixtures/charts-hyperliquid-btc-4h.json","utf8");
const address="http://127.0.0.1:4388";
const server=spawn(process.execPath,[root+"node_modules/vite/bin/vite.js","preview",
  "--config","review/charts/vite.config.ts","--host","127.0.0.1",
  "--port","4388","--strictPort"],{cwd:root,stdio:["ignore","pipe","pipe"]});
let browser;const stderr=[];
server.stderr.on("data",v=>stderr.push(String(v)));
try{
  let ready=false;
  for(let n=0;n<100;n++){
    try{ready=(await fetch(address)).ok;}catch{}
    if(ready)break;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.ok(ready,"V58 review not ready: "+stderr.join(""));
  browser=await chromium.launch({executablePath:process.env.VETO_CHROMIUM_EXECUTABLE||undefined,
    headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
  for(const width of [390,1440]){
    const context=await browser.newContext({
      viewport:{width,height:900},isMobile:width<700,hasTouch:width<700,
      reducedMotion:"reduce",
    });
    await context.addInitScript(clock=>{
      Date.now=()=>clock;
      localStorage.setItem("veto-locale","ru");
      localStorage.setItem("veto-terminal-v19-theme","dark");
      localStorage.setItem("veto-charts-workspace-v10",JSON.stringify({
        symbol:"BTC",interval:"4h",views:{"BTC:4h":{
          mode:"intelligence",layers:["levels","structure"],
          viewport:{count:48,endTime:null,futureBars:0},selectedId:null}},
      }));
    },fixture.req.endTime);
    await context.route("https://api.hyperliquid.xyz/info",route=>{
      const body=route.request().postDataJSON();
      if(body?.type==="meta")return route.fulfill({contentType:"application/json",
        body:JSON.stringify({universe:["BTC","ETH","SOL"].map(name=>({name}))})});
      if(body?.type==="spotMeta")return route.fulfill({contentType:"application/json",
        body:JSON.stringify({tokens:[],universe:[]})});
      if(body?.type==="allMids")return route.fulfill({contentType:"application/json",
        body:JSON.stringify({BTC:"2500",ETH:"1234"})});
      if(body?.type==="candleSnapshot"&&body.req.coin==="BTC"&&body.req.interval==="4h")
        return route.fulfill({contentType:"application/json",body:btc});
      return route.fulfill({status:503,body:"Outside recorded fixture"});
    });
    const page=await context.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(address+"/veto-charts/");
    await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:14000});
    const chart=page.locator(".v10-chart"),bars=await chart.getAttribute("data-bars");
    assert.ok(Number(bars)>=40);
    const summary=page.locator("[data-v52-market-read]");
    assert.equal(await summary.getAttribute("data-market-state"),"LIVE");
    assert.ok(await summary.getByRole("button",{name:"Объяснить"}).isVisible(),
      "Existing VETO NOW to Overview contract preserved");
    const clarity=page.locator("[data-v58-clarity]");
    await clarity.waitFor();
    assert.equal(await clarity.getAttribute("data-v58-source-state"),"CURRENT_CLOSED_BAR");
    assert.equal(await clarity.locator("[data-v58-level]").count(),2);
    await clarity.locator(".v58-clarity-guide > summary").click();
    const guide=clarity.locator("[data-v58-clarity-guide]");
    await guide.waitFor({state:"visible"});
    const legend=await guide.innerText();
    for(const token of ["S / R","MID / C","A / B","BOS / SHIFT?","Пунктир"])
      assert.ok(legend.includes(token),"legend missing "+token);
    await clarity.locator(".v58-clarity-guide > summary").click();
    const active=clarity.locator("[data-v58-level]:not(:disabled)");
    assert.ok(await active.count()>0,"fixture has at least one verified and tappable zone");
    await active.first().click();
    const lens=page.locator('[data-veto-lens][data-v46-lens-state="open"]');
    await lens.waitFor({timeout:8000});
    assert.match(await lens.locator(".v17-lens-explanation").innerText(),
      /ПОЧЕМУ ЭТОТ УРОВЕНЬ/);
    const close=await chart.locator("[data-v58-visible-candle-close]").getAttribute("y1");
    assert.ok(close!==null,"visible last close badge must remain present");
    const prices=await chart.locator("[data-price-label-id]").evaluateAll(
      nodes=>nodes.map(el=>({y:Number(el.getAttribute("data-price-label-y")),
        id:el.getAttribute("data-price-label-id")})));
    const closeY=Number(close);
    assert.ok(prices.every(x=>Math.abs(x.y-(closeY-6))>=18),
      "S/R text labels must not cover the true last-closed price badge");
    assert.equal(await chart.getAttribute("data-bars"),bars,
      "explanations must never mutate OHLCV");
    assert.deepEqual(errors,[],"no page errors in V58 mobile or desktop");
    console.log("PASS V58 "+width+"px: verified levels, guide, tap-to-prove, close-label clearance, unchanged candles");
    await context.close();
  }
}finally{await browser?.close();server.kill("SIGTERM");}
