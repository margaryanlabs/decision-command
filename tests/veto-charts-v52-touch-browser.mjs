import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root=fileURLToPath(new URL("../",import.meta.url));
const fixture=JSON.parse(readFileSync(root+"tests/fixtures/charts-hyperliquid-request.json","utf8"));
const btc=readFileSync(root+"tests/fixtures/charts-hyperliquid-btc-4h.json","utf8");
const address="http://127.0.0.1:4352";
const server=spawn(process.execPath,[root+"node_modules/vite/bin/vite.js","preview",
  "--config","review/charts/vite.config.ts","--host","127.0.0.1",
  "--port","4352","--strictPort"],{cwd:root,stdio:["ignore","pipe","pipe"]});
let browser;const stderr=[];
server.stderr.on("data",v=>stderr.push(String(v)));
try{
  let ready=false;
  for(let attempt=0;attempt<100;attempt++){
    try{ready=(await fetch(address)).ok;}catch{ /* Vite starts */ }
    if(ready)break;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.ok(ready,"V52 preview server unavailable "+stderr.join(""));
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
    let candles=0;
    await context.route("https://api.hyperliquid.xyz/info",route=>{
      const body=route.request().postDataJSON();
      if(body?.type==="meta")return route.fulfill({contentType:"application/json",
        body:JSON.stringify({universe:["BTC","ETH","SOL","DOGE"].map(name=>({name}))})});
      if(body?.type==="spotMeta")return route.fulfill({contentType:"application/json",
        body:JSON.stringify({tokens:[],universe:[]})});
      if(body?.type==="candleSnapshot"&&body.req.coin==="BTC"&&body.req.interval==="4h"){
        candles++;return route.fulfill({contentType:"application/json",body:btc});
      }
      return route.fulfill({status:503,body:"Outside pinned fixture"});
    });
    await context.route("https://api.iconify.design/cryptocurrency-color/*",route=>{
      const symbol=route.request().url().split("/").at(-1)?.toLowerCase();
      if(symbol==="doge.svg") return route.fulfill({status:404,body:"Unknown mark"});
      return route.fulfill({contentType:"image/svg+xml",
        body:'<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="15" fill="#f3b33e"/></svg>'});
    });
    const page=await context.newPage();
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.goto(address+"/veto-charts/");
    await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:14000});
    const plot=page.locator(".v10-chart");
    const bars=await plot.getAttribute("data-bars");
    assert.ok(Number(bars)>40&&candles>0,"must render genuine fixture-backed BTC candles");
    const summary=page.locator("[data-v52-market-read]");
    await summary.waitFor({state:"visible"});
    assert.equal(await summary.getAttribute("data-market-state"),"LIVE");
    assert.match(await summary.innerText(),/Структура:/);
    assert.match(await summary.innerText(),/Закр\./);
    assert.ok(await summary.getByRole("button",{name:"Объяснить"}).isVisible());

    const picker=page.locator("[data-v43-market-picker]");
    const currentLogo=picker.locator("> summary [data-v52-coin-logo]");
    assert.equal(await currentLogo.getAttribute("data-v52-coin-logo"),"BTC");
    assert.match(await currentLogo.locator("img").getAttribute("src"),/cryptocurrency-color\/btc\.svg$/);
    await picker.locator(":scope > summary").click();
    await picker.getByRole("textbox",{name:"Поиск по всем доступным рынкам"}).fill("DOGE");
    const doge=picker.locator(".v43-market-row").filter({hasText:"DOGE"});
    await doge.waitFor({state:"visible"});
    const dogeLogo=doge.locator('[data-v52-coin-logo="DOGE"]');
    await dogeLogo.scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>
      document.querySelector('[data-v52-coin-logo="DOGE"]')?.getAttribute("data-logo-fallback")==="true",
      null,{timeout:8000});
    assert.equal(await dogeLogo.locator("img").count(),0,
      "a missing logo never becomes another token's fake emblem");
    assert.equal((await dogeLogo.innerText()).trim(),"D");
    await picker.locator(":scope > summary").click();

    const before=await plot.getAttribute("data-end");
    assert.ok(before,"closed-bar timestamp is required before touch pan");
    await plot.scrollIntoViewIfNeeded();
    const bounds=await plot.boundingBox();
    assert.ok(bounds&&bounds.height>250,"actual SVG chart geometry");
    if(width<700){
      const point={x:Math.round(bounds.x+bounds.width*.43),
        y:Math.round(bounds.y+bounds.height*.4)};
      const session=await context.newCDPSession(page);
      await session.send("Input.dispatchTouchEvent",{
        type:"touchStart",touchPoints:[point],
      });
      await new Promise(r=>setTimeout(r,28));
      for(let step=1;step<=9;step++){
        await session.send("Input.dispatchTouchEvent",{
          type:"touchMove",touchPoints:[{
            x:Math.round(point.x+step*8),
            y:Math.round(point.y+step*13),
          }],
        });
        await new Promise(r=>setTimeout(r,18));
      }
      await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      await page.waitForFunction(original=>
        document.querySelector(".v10-chart")?.getAttribute("data-end")!==original,
        before,{timeout:8000});
      assert.equal(await plot.getAttribute("data-v52-pointer-input"),"touch");
      const outline=await plot.evaluate(el=>{
        el.focus();
        return getComputedStyle(el).outlineStyle;
      });
      assert.equal(outline,"none","an ordinary touch must never draw white SVG border");
      await page.keyboard.press("ArrowLeft");
      assert.equal(await plot.getAttribute("data-v52-pointer-input"),"keyboard",
        "real keyboard users must retain a focus affordance");
    }else{
      const point={x:bounds.x+bounds.width*.4,y:bounds.y+bounds.height*.4};
      await page.mouse.move(point.x,point.y);
      await page.mouse.down();
      await page.mouse.move(point.x+90,point.y+145,{steps:11});
      await page.mouse.up();
      await page.waitForFunction(original=>
        document.querySelector(".v10-chart")?.getAttribute("data-end")!==original,
        before,{timeout:8000});
    }
    assert.equal(await plot.getAttribute("data-bars"),bars,
      "panning must never alter sourced candle count");
    assert.deepEqual(errors,[],"no crash during diagonal swipe and icon failure");
    console.log("PASS V52 "+width+"px: chart pan, touch focus, authentic logo fallback and verified market briefing");
    await context.close();
  }
}finally{
  await browser?.close();
  server.kill("SIGTERM");
}
