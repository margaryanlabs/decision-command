import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

const root=fileURLToPath(new URL("../",import.meta.url));
const fixture=JSON.parse(readFileSync(root+"tests/fixtures/charts-hyperliquid-request.json","utf8"));
const btc=readFileSync(root+"tests/fixtures/charts-hyperliquid-btc-4h.json","utf8");
const address="http://127.0.0.1:4364";
const server=spawn(process.execPath,[root+"node_modules/vite/bin/vite.js","preview",
  "--config","review/charts/vite.config.ts","--host","127.0.0.1",
  "--port","4364","--strictPort"],{cwd:root,stdio:["ignore","pipe","pipe"]});
const stderr=[];server.stderr.on("data",v=>stderr.push(String(v)));
let browser;
try{
  let ready=false;
  for(let i=0;i<100;i++){
    try{ready=(await fetch(address)).ok}catch{}
    if(ready)break;
    await new Promise(r=>setTimeout(r,100));
  }
  assert.ok(ready,"V54 preview unavailable "+stderr.join(""));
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
      const registry=[];
      class FakeSocket{
        readyState=0;onopen=null;onmessage=null;onclose=null;onerror=null;sent=[];
        constructor(url){this.url=url;registry.push(this);
          setTimeout(()=>{this.readyState=1;this.onopen?.({});},0);}
        send(raw){this.sent.push(JSON.parse(raw));}
        close(){this.readyState=3;this.onclose?.({code:1000});}
        emit(packet){this.onmessage?.({data:JSON.stringify(packet)});}
      }
      window.__v54TestSockets=registry;
      window.WebSocket=FakeSocket;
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
    const page=await context.newPage(),failures=[];
    page.on("pageerror",e=>failures.push(e.message));
    await page.goto(address+"/veto-charts/");
    await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:14000});
    const chart=page.locator(".v10-chart"),bars=await chart.getAttribute("data-bars");
    const rail=page.locator("[data-v54-live-market]");
    await rail.waitFor();
    await page.waitForFunction(()=>window.__v54TestSockets?.some(s=>s.sent?.length===2),null,
      {timeout:10000});
    const subs=await page.evaluate(()=>window.__v54TestSockets.at(-1).sent);
    assert.deepEqual(subs.map(x=>x.subscription.type),["trades","l2Book"]);
    assert.ok(subs.every(x=>x.subscription.coin==="BTC"));
    assert.equal(await rail.locator(".v54-details").count(),0,
      "Professional market pane remains collapsed by default");
    await page.evaluate(()=>{
      const s=window.__v54TestSockets.at(-1),time=Date.now()-100;
      s.emit({channel:"trades",isSnapshot:true,data:[
        {coin:"BTC",side:"B",px:"2500",sz:"60",time,tid:1000}]});
      s.emit({channel:"trades",data:[
        {coin:"ETH",side:"B",px:"2500",sz:"60",time,tid:1001},
        {coin:"BTC",side:"B",px:"2500",sz:"60",time,tid:1002}]});
      s.emit({channel:"l2Book",data:{coin:"BTC",time,
        levels:[[{px:"2499",sz:"100"},{px:"2498",sz:"20"}],
                [{px:"2501",sz:"50"},{px:"2502",sz:"20"}]]}});
    });
    await page.waitForFunction(()=>document.querySelector("[data-v54-live-market]")
      ?.getAttribute("data-v54-feed-state")==="LIVE",null,{timeout:8000});
    assert.match(await rail.locator(".v54-summary").innerText(),/Крупная исполненная покупка/);
    await rail.locator(".v54-expand").click();
    await rail.locator(".v54-details").waitFor();
    await rail.getByRole("button",{name:"Сделки"}).click();
    await rail.locator("[data-v54-trades] .v54-table-row").first().waitFor();
    assert.equal(await rail.locator("[data-v54-trades] .v54-table-row").count(),1,
      "Other-market and historical snapshot executions cannot leak into BTC");
    await rail.getByRole("button",{name:"Стакан"}).click();
    await rail.locator("[data-v54-book] .v54-book-side").first().waitFor();
    assert.equal(await rail.locator("[data-v54-book] .v54-book-side").count(),2);
    assert.equal(await chart.getAttribute("data-bars"),bars,
      "Live observations must not mutate the verified candle chart");
    assert.deepEqual(failures,[]);
    console.log("PASS V54 "+width+"px: read-only WS, flow, trades, book, event, stable OHLCV");
    await context.close();
  }
}finally{await browser?.close();server.kill("SIGTERM");}
