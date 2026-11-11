import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

const root = fileURLToPath(new URL("../",import.meta.url));
const req = JSON.parse(readFileSync(root+"tests/fixtures/charts-hyperliquid-request.json","utf8"));
const btc = readFileSync(root+"tests/fixtures/charts-hyperliquid-btc-4h.json","utf8");
const address="http://127.0.0.1:4394";
const server=spawn(process.execPath,[root+"node_modules/vite/bin/vite.js","preview",
  "--config","review/charts/vite.config.ts","--host","127.0.0.1",
  "--port","4394","--strictPort"],{cwd:root,stdio:["ignore","pipe","pipe"]});
let browser;
const stderr=[];
server.stderr.on("data",value=>stderr.push(String(value)));
try {
  let ready=false;
  for(let attempt=0;attempt<100;attempt++){
    try { ready=(await fetch(address)).ok; } catch { /* preview startup */ }
    if(ready)break;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.ok(ready,"V64 needs built preview: "+stderr.join(""));
  browser=await chromium.launch({executablePath:process.env.VETO_CHROMIUM_EXECUTABLE||undefined,
    headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
  for(const width of [390,1440]){
    const context=await browser.newContext({viewport:{width,height:900},
      isMobile:width<700,hasTouch:width<700,reducedMotion:"reduce"});
    await context.addInitScript(clock=>{
      Date.now=()=>clock;
      localStorage.setItem("veto-locale","ru");
      localStorage.setItem("veto-terminal-v19-theme","dark");
      localStorage.setItem("veto-charts-workspace-v10",JSON.stringify({
        symbol:"BTC",interval:"4h",views:{"BTC:4h":{
          mode:"intelligence",layers:["levels","structure"],
          viewport:{count:48,endTime:null,futureBars:8},selectedId:null,
        }},
      }));
    },req.req.endTime);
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
      return route.fulfill({status:503,body:"Not available in recorded venue fixtures"});
    });
    const page=await context.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(address+"/veto-charts/");
    await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:14000});
    const chart=page.locator(".v10-chart");
    const bars=await chart.getAttribute("data-bars");
    const close=await chart.locator("[data-v58-visible-candle-close]").getAttribute("y1");
    assert.ok(Number(bars)>40);
    if(width===390){
      assert.equal(await page.locator("[data-v18-tabs]").isVisible(),false,
        "duplicate upper navigation should be absent for the phone");
      const firstFold=await chart.boundingBox();
      assert.ok(firstFold&&firstFold.y<350,"chart remains visible above the mobile first fold");
      const dock=page.locator(".v10-mobile-dock");
      assert.equal(await dock.getAttribute("data-v64-active-route"),"chart");
      const chartBtn=dock.getByRole("button",{name:"График"});
      const moreBtn=dock.getByRole("button",{name:"Ещё"});
      assert.equal(await chartBtn.getAttribute("aria-current"),"page");

      await moreBtn.click();
      assert.equal(await moreBtn.getAttribute("aria-expanded"),"true");
      assert.equal(await dock.getAttribute("data-v64-active-route"),"more");
      await page.waitForFunction(() =>
        document.activeElement?.closest("#v64-mobile-more") !== null,
        null, {timeout:3000});
      const scrim=page.locator("[data-v64-more-backdrop]");
      await scrim.waitFor({state:"visible"});
      const more=page.locator(".v10-more-menu");
      const menuBox=await more.boundingBox();
      assert.ok(menuBox&&menuBox.height<650,"More must be scrollable, never cover the full phone");
      await more.getByRole("button",{name:"Анализ рынка"}).click();
      const overview=page.locator('.v10-panel.is-open[data-v46-tab="overview"]');
      await overview.waitFor();
      await page.waitForFunction(()=>
        document.querySelector('.v10-panel.is-open')?.getAttribute("data-sheet-size")==="peek");
      assert.equal(await dock.getAttribute("data-v64-active-route"),"context");
      assert.equal(await chartBtn.getAttribute("aria-current"),null);
      await overview.locator(".v46-sheet-resize").click();
      assert.equal(await overview.getAttribute("data-sheet-size"),"full");

      // Opening More from a sheet must not leave a second interactive overlay.
      await moreBtn.click();
      assert.equal(await overview.isVisible(),false);
      await scrim.waitFor({state:"visible"});
      await page.keyboard.press("Escape");
      assert.equal(await page.locator("[data-v64-more-backdrop]").count(),0);
      assert.equal(await moreBtn.evaluate(el=>document.activeElement===el),true,
        "Escape must return focus to the original More trigger");
      await dock.getByRole("button",{name:"Сценарии"}).click();
      const scenarios=page.locator('.v10-panel.is-open[data-v46-tab="scenarios"]');
      await scenarios.waitFor();
      assert.equal(await scenarios.getAttribute("data-sheet-size"),"half");
      assert.equal(await dock.getAttribute("data-v64-active-route"),"scenarios");
      await dock.getByRole("button",{name:"Ask VETO"}).click();
      const ask=page.locator('.v10-panel.is-open[data-v46-tab="ask"]');
      await ask.waitFor();
      assert.equal(await ask.getAttribute("data-sheet-size"),"half");
      assert.equal(await dock.getAttribute("data-v64-active-route"),"ask");
      await dock.getByRole("button",{name:"Память"}).click();
      const memory=page.locator('.v10-panel.is-open[data-v46-space="memory"]');
      await memory.waitFor();
      assert.equal(await dock.getAttribute("data-v64-active-route"),"memory");
      await chartBtn.click();
      assert.equal(await dock.getAttribute("data-v64-active-route"),"chart");
      assert.equal(await page.locator(".v10-panel.is-open").count(),0);

      await moreBtn.click();
      await more.getByRole("button",{name:"Машина времени"}).click();
      assert.equal(await dock.getAttribute("data-v64-active-route"),"context",
        "Timeline must not masquerade as active Chart");
      await chartBtn.click();
      assert.equal(await dock.getAttribute("data-v64-active-route"),"chart",
        "Chart returns from timeline with no extra history pane");
      await moreBtn.click();
      await page.locator("[data-v64-more-backdrop]").click({position:{x:8,y:35}});
      assert.equal(await moreBtn.getAttribute("aria-expanded"),"false");
    } else {
      assert.equal(await page.locator("[data-v18-tabs]").isVisible(),true,
        "desktop navigation remains unchanged");
      assert.equal(await page.locator(".v10-mobile-dock").isVisible(),false);
    }
    assert.equal(await chart.getAttribute("data-bars"),bars,"navigation never alters candle count");
    assert.equal(await chart.locator("[data-v58-visible-candle-close]").getAttribute("y1"),close,
      "navigation preserves exact source close price geometry");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),
      false,"V64 does not introduce horizontal overflow");
    assert.deepEqual(errors,[],"no React runtime errors on V64 mobile navigation");
    console.log("PASS V64 "+width+"px: chart / More / overview peek / Ask / scenarios / memory / Time Machine");
    await context.close();
  }
}finally{await browser?.close();server.kill("SIGTERM");}
