import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

const root=fileURLToPath(new URL("../",import.meta.url));
const fixture=JSON.parse(readFileSync(root+"tests/fixtures/charts-hyperliquid-request.json","utf8"));
const btc=readFileSync(root+"tests/fixtures/charts-hyperliquid-btc-4h.json","utf8");
const address="http://127.0.0.1:4389";
const server=spawn(process.execPath,[root+"node_modules/vite/bin/vite.js","preview",
  "--config","review/charts/vite.config.ts","--host","127.0.0.1",
  "--port","4389","--strictPort"],{cwd:root,stdio:["ignore","pipe","pipe"]});
let browser;const stderr=[];
server.stderr.on("data",v=>stderr.push(String(v)));
try{
 let ready=false;
 for(let n=0;n<100;n++){
   try{ready=(await fetch(address)).ok;}catch{}
   if(ready)break;
   await new Promise(resolve=>setTimeout(resolve,100));
 }
 assert.ok(ready,"V59 review not ready "+stderr.join(""));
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
     return route.fulfill({status:503,body:"Outside recorded fixtures"});
   });
   const page=await context.newPage(),errors=[];
   page.on("pageerror",e=>errors.push(e.message));
   await page.goto(address+"/veto-charts/");
   await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:14000});
   const chart=page.locator(".v10-chart"),bars=await chart.getAttribute("data-bars");
   assert.ok(Number(bars)>40);
   const close=await chart.locator("[data-v58-visible-candle-close]").getAttribute("y1");
   const initialBox=await chart.boundingBox();
   if(width<700)assert.ok(initialBox&&initialBox.y<350,
     "V59 optional market map must preserve tall mobile first-fold chart");
   const clarity=page.locator("[data-v58-clarity]");
   await clarity.waitFor();
   assert.equal(await clarity.locator("[data-v59-market-map]").isVisible(),false,
     "V59 remains behind one opt-in explanation; no new chart overlay");
   await clarity.locator(".v58-clarity-guide > summary").click();
   const map=clarity.locator("[data-v59-market-map]");
   await map.waitFor({state:"visible"});
   assert.equal(await map.getAttribute("data-v59-map-state"),"CURRENT_CLOSED_BAR");
   assert.equal(await map.locator("[data-v59-pivot]").count(),2);
   assert.equal(await map.locator("[data-v59-condition]").count(),2);
   assert.match(await map.innerText(),/ДВА УСЛОВНЫХ СЦЕНАРИЯ/);
   assert.match(await map.innerText(),/2 последующих закрытия/);
   const valid=map.locator("[data-v59-condition]:not(:disabled)");
   const count=await valid.count();
   // Some candle windows have no source-backed conditional hypothesis.
   // Test must NEVER fabricate one to make the visual look populated.
   if(count){
     await valid.first().click();
     const focused=page.locator("[data-v22-scenario-focus='active']");
     await focused.waitFor({timeout:8000});
     assert.equal(await clarity.locator(".v58-clarity-guide").getAttribute("open"),null,
       "V59 help must close when a scenario becomes focused on the chart");
     assert.equal(await chart.getAttribute("data-bars"),bars);
   }
   if(await clarity.locator(".v58-clarity-guide").getAttribute("open")!==null)
     await clarity.locator(".v58-clarity-guide > summary").click();
   assert.equal(await chart.getAttribute("data-bars"),bars);
   assert.equal(await chart.locator("[data-v58-visible-candle-close]").getAttribute("y1"),close,
     "V59 never modifies candle close or geometry");
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,
     "V59 does not create horizontal document overflow");
   assert.deepEqual(errors,[],"no runtime errors in V59 Android/desktop map");
   console.log("PASS V59 "+width+"px: same-bar market map, optional two-sided scenarios, untouched OHLCV, preserved mobile fold");
   await context.close();
 }
}finally{await browser?.close();server.kill("SIGTERM");}
