import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

const root=fileURLToPath(new URL("../",import.meta.url));
const fixture=JSON.parse(readFileSync(root+"tests/fixtures/charts-hyperliquid-request.json","utf8"));
const btc=readFileSync(root+"tests/fixtures/charts-hyperliquid-btc-4h.json","utf8");
const address="http://127.0.0.1:4392";
const server=spawn(process.execPath,[root+"node_modules/vite/bin/vite.js","preview",
  "--config","review/charts/vite.config.ts","--host","127.0.0.1",
  "--port","4392","--strictPort"],{cwd:root,stdio:["ignore","pipe","pipe"]});
let browser;const stderr=[];
server.stderr.on("data",v=>stderr.push(String(v)));
try{
 let ready=false;
 for(let n=0;n<100;n++){
   try{ready=(await fetch(address)).ok;}catch{}
   if(ready)break;
   await new Promise(resolve=>setTimeout(resolve,100));
 }
 assert.ok(ready,"V61 review not ready "+stderr.join(""));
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
   page.on("pageerror",err=>errors.push(err.message));
   await page.goto(address+"/");
   await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:14000});
   const chart=page.locator(".v10-chart"),bars=await chart.getAttribute("data-bars");
   // data-bars is the VISIBLE window, not the 240-bar validated source history.
   assert.ok(Number(bars)>=40);
   const lastClose=await chart.locator("[data-v58-visible-candle-close]").getAttribute("y1");
   const before=await chart.boundingBox();
   if(width===390)assert.ok(before&&before.y<350,"V61 may not shift first-fold chart down");
   assert.equal(await page.locator("[data-v62-effort]").count(),0,
     "effort-range detail must remain fully opt-in");
   const bodies=chart.locator("[data-candle-geometry] rect");
   const hit=await bodies.evaluateAll(nodes=>nodes.findIndex(node=>{
     const b=node.getBoundingClientRect();
     if(b.width<1||b.height<1)return false;
     const x=b.left+b.width/2,y=b.top+b.height/2;
     return document.elementFromPoint(x,y)===node;
   }));
   assert.ok(hit>=0,"find visible exchange candle to inspect");
   await bodies.nth(hit).click({force:true});
   const ribbon=page.locator("[data-v21-candle-ribbon]");
   await ribbon.waitFor();
   assert.equal(await page.locator("[data-v62-effort]").count(),0,
     "selected candle ribbon stays compact until inspection requested");
   await ribbon.getByRole("button",{name:"Разобрать"}).click();
   const details=page.locator("[data-v20-candle-inspector]");
   await details.waitFor();
   const read=details.locator("[data-v61-candle-context]");
   await read.waitFor();
   assert.equal(await read.getAttribute("data-v61-context-state"),"READY");
   assert.equal(await read.getAttribute("data-v61-context-close-time"),
     await ribbon.getAttribute("data-close-time"));
   const range=await read.locator("[data-v61-range-ratio]").innerText();
   assert.match(range,/^\d+(?:\.\d+)?×$/,"source-backed relative range vs previous 20");
   assert.ok(["EXPANDED","TYPICAL","COMPRESSED"].includes(
     await read.getAttribute("data-v61-context-range")));
   assert.ok(["ABOVE_PRIOR_HIGH","BELOW_PRIOR_LOW","WITHIN_PRIOR_RANGE"].includes(
     await read.locator(".v61-context-position").getAttribute("data-v61-close-position")));
   const effort=details.locator("[data-v62-effort]");
   await effort.waitFor();
   assert.equal(await effort.getAttribute("data-v62-state"),"READY");
   assert.equal(await effort.getAttribute("data-v62-close-time"),
     await ribbon.getAttribute("data-close-time"),"V62 matches exact pinned source bar");
   const renderedVolume=await effort.locator("[data-v62-volume-ratio]").innerText();
   const renderedRange=await effort.locator("[data-v62-range-ratio]").innerText();
   // Independently recompute both evidence denominators from the *captured*
   // exchange fixture. No invented visual sample or future-bar leakage.
   const provider=JSON.parse(btc);
   const selectedTime=Number(await ribbon.getAttribute("data-close-time"));
   const barIndex=provider.findIndex(b=>Number(b.T)===selectedTime);
   assert.ok(barIndex>=20,"selected bar has 20 preceding venue bars");
   const past=provider.slice(barIndex-20,barIndex);
   const point=provider[barIndex];
   const priorMean=past.reduce((acc,b)=>acc+Number(b.v),0)/20;
   const historicalRanges=past.map(b=>Number(b.h)-Number(b.l)).sort((a,b)=>a-b);
   const median=(historicalRanges[9]+historicalRanges[10])/2;
   assert.equal(renderedVolume,(Number(point.v)/priorMean).toFixed(2)+"×",
     "V62 volume ratio matches exact observed OHLCV");
   assert.equal(renderedRange,
     ((Number(point.h)-Number(point.l))/median).toFixed(2)+"×",
     "V62 range ratio matches exact observed OHLCV");
   assert.equal(await effort.locator("[data-v62-observation]").count(),1);
   assert.ok(["HIGH","NORMAL","LOW"].includes(
     await effort.locator("[data-v62-volume-regime]").getAttribute("data-v62-volume-regime")));
   assert.ok(["EXPANDED","TYPICAL","COMPRESSED"].includes(
     await effort.locator("[data-v62-range-regime]").getAttribute("data-v62-range-regime")));
   assert.equal(await effort.getAttribute("data-v62-pair"),
     (await effort.locator("[data-v62-volume-regime]").getAttribute("data-v62-volume-regime"))+
       "_"+(await effort.locator("[data-v62-range-regime]").getAttribute("data-v62-range-regime")));
   const bounds=await details.boundingBox();
   const plot=await chart.boundingBox();
   assert.ok(bounds&&plot&&bounds.y>=plot.y+plot.height-2,
     "V61 historical research must be BELOW plotting area");
   assert.equal(await chart.getAttribute("data-bars"),bars);
   assert.equal(await chart.locator("[data-v58-visible-candle-close]").getAttribute("y1"),lastClose);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,
     "no horizontal overflow from V61 in narrow Android view");
   await details.getByRole("button",{name:"Закрыть паспорт свечи"}).click();
   assert.equal(await page.locator("[data-v61-candle-context]").count(),0);
   assert.equal(await page.locator("[data-v62-effort]").count(),0);
   assert.deepEqual(errors,[],"V61 must not throw during candle inspection");
   console.log("PASS V62 "+width+"px: captured exact 20-bar venue ratios, closeTime proof, X-Ray-only and unchanged chart");
   await context.close();
 }
}finally{await browser?.close();server.kill("SIGTERM");}
