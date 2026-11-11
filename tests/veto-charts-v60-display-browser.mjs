import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

const root=fileURLToPath(new URL("../",import.meta.url));
const fixture=JSON.parse(readFileSync(root+"tests/fixtures/charts-hyperliquid-request.json","utf8"));
const btc=readFileSync(root+"tests/fixtures/charts-hyperliquid-btc-4h.json","utf8");
const address="http://127.0.0.1:4390";
const server=spawn(process.execPath,[root+"node_modules/vite/bin/vite.js","preview",
  "--config","review/charts/vite.config.ts","--host","127.0.0.1",
  "--port","4390","--strictPort"],{cwd:root,stdio:["ignore","pipe","pipe"]});
let browser;const stderr=[];
server.stderr.on("data",v=>stderr.push(String(v)));
try{
  let ready=false;
  for(let i=0;i<100;i++){
    try{ready=(await fetch(address)).ok}catch{}
    if(ready)break;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.ok(ready,"V60 review not ready: "+stderr.join(""));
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
          viewport:{count:48,endTime:null,futureBars:0},selectedId:null,
        }},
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
      return route.fulfill({status:503,body:"Unexpected public source query"});
    });
    const page=await context.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(address+"/veto-charts/");
    await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:14000});
    const workspace=page.locator("[data-v60-display-mode]");
    const chart=page.locator(".v10-chart");
    const initialBars=await chart.getAttribute("data-bars");
    const close=await chart.locator("[data-v58-visible-candle-close]").getAttribute("y1");
    const before=await chart.boundingBox();
    assert.equal(await workspace.getAttribute("data-v60-display-mode"),"smart");
    assert.equal(await workspace.getAttribute("data-workspace-mode"),"intelligence");
    assert.ok(Number(initialBars)>40);
    if(width===390)assert.ok(before&&before.y<350,"no added mobile row");
    const modePicker=page.locator("[data-v60-mode-picker]");
    const trigger=modePicker.locator("[data-v60-mode-trigger]");
    await trigger.click();
    assert.equal(await trigger.getAttribute("aria-expanded"),"true");
    const menu=modePicker.locator("[data-v60-mode-menu]");
    assert.equal(await menu.isVisible(),true);
    assert.equal(await menu.locator("button[data-v60-option]").count(),3);
    assert.equal(await menu.locator("[data-v60-option='smart']").getAttribute("aria-pressed"),"true");
    await menu.locator("[data-v60-option='clean']").click();
    assert.equal(await workspace.getAttribute("data-workspace-mode"),"clean");
    assert.equal(await workspace.getAttribute("data-v60-display-mode"),"clean");
    assert.equal(await menu.isVisible(),false);
    assert.equal(await chart.getAttribute("data-bars"),initialBars);
    assert.equal(await chart.locator("[data-v58-visible-candle-close]").getAttribute("y1"),close);
    await trigger.click();
    await menu.locator("[data-v60-option='pro']").click();
    assert.equal(await workspace.getAttribute("data-v60-display-mode"),"pro");
    assert.equal(await workspace.getAttribute("data-workspace-mode"),"forensic");
    // The existing workspace store persists analysis settings without
    // modifying source candle data or any drawing history.
    await page.waitForFunction(()=>{
      try{
        const views=JSON.parse(localStorage.getItem("veto-charts-workspace-v10")||"{}").views;
        return views?.["BTC:4h"]?.mode==="forensic"&&
          ["levels","ema","fibonacci","pivots","trendlines","structure"]
            .every(layer=>views["BTC:4h"].layers.includes(layer));
      }catch{return false}
    },null,{timeout:5000});
    assert.equal(await chart.getAttribute("data-bars"),initialBars);
    await trigger.click();
    assert.equal(await menu.locator("[data-v60-option='pro']").getAttribute("aria-pressed"),"true");
    await page.keyboard.press("Escape");
    assert.equal(await menu.isVisible(),false,"Escape closes the floating selector");
    await page.getByRole("button",{name:"Инструменты и индикаторы"}).click();
    const advanced=page.locator(".v10-modes");
    await advanced.waitFor({state:"visible"});
    assert.equal(await advanced.locator("button[data-v60-advanced-mode]").count(),3);
    await advanced.locator("[data-v60-advanced-mode='smart']").click();
    assert.equal(await workspace.getAttribute("data-workspace-mode"),"intelligence");
    assert.equal(await workspace.getAttribute("data-v60-display-mode"),"smart");
    assert.equal(await chart.getAttribute("data-bars"),initialBars);
    assert.equal(await chart.locator("[data-v58-visible-candle-close]").getAttribute("y1"),close);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,
      "V60 selector must not cause horizontal scrolling on Android");
    assert.deepEqual(errors,[],"V60 display modes may not produce browser runtime exceptions");
    console.log("PASS V60 "+width+"px: clean/smart/pro, live exact candles, persistence, keyboard and mobile height");
    await context.close();
  }
}finally{await browser?.close();server.kill("SIGTERM");}
