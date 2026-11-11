import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

const root=fileURLToPath(new URL("../",import.meta.url));
const fixture=JSON.parse(readFileSync(root+"tests/fixtures/charts-hyperliquid-request.json","utf8"));
const btc=readFileSync(root+"tests/fixtures/charts-hyperliquid-btc-4h.json","utf8");
const address="http://127.0.0.1:4398";
const server=spawn(process.execPath,[root+"node_modules/vite/bin/vite.js","preview",
  "--config","review/charts/vite.config.ts","--host","127.0.0.1",
  "--port","4398","--strictPort"],{cwd:root,stdio:["ignore","pipe","pipe"]});
let browser;
const stderr=[];server.stderr.on("data",v=>stderr.push(String(v)));
try {
  let ready=false;
  for(let i=0;i<100;i++){
    try{ready=(await fetch(address)).ok;}catch{}
    if(ready)break;
    await new Promise(r=>setTimeout(r,100));
  }
  assert.ok(ready,"V68 must test an actual built review artifact: "+stderr.join(""));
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
      const sockets=[];
      class FakeSocket {
        readyState=0;onopen=null;onmessage=null;onclose=null;onerror=null;sent=[];
        constructor(){sockets.push(this);setTimeout(()=>{this.readyState=1;this.onopen?.({});},0);}
        send(x){this.sent.push(JSON.parse(x));}
        close(){this.readyState=3;this.onclose?.({code:1000});}
        emit(x){this.onmessage?.({data:JSON.stringify(x)});}
      }
      window.__v68Sockets=sockets;
      window.WebSocket=FakeSocket;
    },fixture.req.endTime);
    await ctx.route("https://api.hyperliquid.xyz/info",route=>{
      const data=route.request().postDataJSON();
      if(data?.type==="meta")return route.fulfill({contentType:"application/json",
        body:JSON.stringify({universe:["BTC","ETH","SOL"].map(name=>({name}))})});
      if(data?.type==="spotMeta")return route.fulfill({contentType:"application/json",
        body:JSON.stringify({tokens:[],universe:[]})});
      if(data?.type==="allMids")return route.fulfill({contentType:"application/json",
        body:JSON.stringify({BTC:"2500",ETH:"1500",SOL:"100"})});
      if(data?.type==="candleSnapshot"&&data.req.coin==="BTC"&&data.req.interval==="4h")
        return route.fulfill({contentType:"application/json",body:btc});
      return route.fulfill({status:503,body:"No recorded venue source"});
    });
    const page=await ctx.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(address+"/veto-charts/");
    await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:14000});
    const chart=page.locator(".v10-chart");
    const originalBars=await chart.getAttribute("data-bars");
    const rail=page.locator("[data-v54-live-market]");
    await rail.locator(".v54-expand").click();
    await rail.locator(".v54-details").waitFor();
    const cvd=page.locator("[data-v68-cvd]");
    await cvd.waitFor();
    assert.equal(await cvd.getAttribute("data-v68-cvd-state"),"WITHHELD");
    await page.waitForFunction(()=>window.__v68Sockets?.some(s=>s.sent.length===2),
      null,{timeout:8000});
    await page.evaluate(()=>{
      const socket=window.__v68Sockets.at(-1),time=Date.now()-100;
      socket.emit({channel:"trades",isSnapshot:true,data:[
        {coin:"BTC",side:"B",px:"2500",sz:"999",time,tid:10}]});
      socket.emit({channel:"trades",data:[
        {coin:"BTC",side:"B",px:"2500",sz:"10",time,tid:11},
        {coin:"BTC",side:"B",px:"2500",sz:"10",time,tid:11},
        {coin:"BTC",side:"A",px:"2500",sz:"4",time,tid:12},
        {coin:"ETH",side:"B",px:"2500",sz:"100",time,tid:13},
      ]});
    });
    await page.waitForFunction(()=>document.querySelector("[data-v68-cvd]")?.getAttribute("data-v68-cvd-state")==="OBSERVED",
      null,{timeout:9000});
    assert.match(await cvd.innerText(),/15(?:\.0)?k USD/);
    assert.match(await cvd.innerText(),/2 наблюдаемых сделок/);
    assert.match(await cvd.innerText(),/Не биржевой CVD за всё время/);
    assert.equal(await chart.getAttribute("data-bars"),originalBars,
      "session CVD must never modify candle chart");
    await rail.getByRole("button",{name:"Контекст"}).click();
    await page.locator('[data-v68-cvd-chain="OBSERVED"]').waitFor();
    assert.match(await page.locator("[data-v68-cvd-chain]").innerText(),/15,000/);
    await rail.getByRole("button",{name:"Поток",exact:true}).click();
    await ctx.setOffline(true);
    await page.waitForFunction(()=>document.querySelector("[data-v68-cvd]")?.getAttribute("data-v68-cvd-state")==="WITHHELD",
      null,{timeout:9000});
    assert.equal(await chart.getAttribute("data-bars"),originalBars);
    const rect=await cvd.boundingBox();
    assert.ok(rect && rect.x>=0 && rect.x+rect.width<=width+2,
      "CVD evidence must fit viewport on mobile");
    assert.deepEqual(errors,[]);
    console.log("PASS V68 "+width+"px: dedup/snapshot, observed CVD, offline abstention, chart invariant");
    await ctx.close();
  }
}finally{await browser?.close();server.kill("SIGTERM");}
