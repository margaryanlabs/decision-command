import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

const root=fileURLToPath(new URL("../",import.meta.url));
const fixture=JSON.parse(readFileSync(root+"tests/fixtures/charts-hyperliquid-request.json","utf8"));
const btc=readFileSync(root+"tests/fixtures/charts-hyperliquid-btc-4h.json","utf8");
const address="http://127.0.0.1:4402";
const server=spawn(process.execPath,[root+"node_modules/vite/bin/vite.js","preview",
  "--config","review/charts/vite.config.ts","--host","127.0.0.1",
  "--port","4402","--strictPort"],{cwd:root,stdio:["ignore","pipe","pipe"]});
const stderr=[];server.stderr.on("data",v=>stderr.push(String(v)));
let browser;
try{
  let ready=false;
  for(let i=0;i<100;i++){
    try{ready=(await fetch(address)).ok;}catch{}
    if(ready)break;
    await new Promise(r=>setTimeout(r,100));
  }
  assert.ok(ready,"V72 must test the actual source-pinned Vite build: "+stderr.join(""));
  browser=await chromium.launch({
    executablePath:process.env.VETO_CHROMIUM_EXECUTABLE||undefined,
    headless:true,args:["--no-sandbox","--disable-dev-shm-usage"],
  });
  for(const width of [390,1440]){
    const ctx=await browser.newContext({
      viewport:{width,height:900},isMobile:width<700,hasTouch:width<700,
      reducedMotion:"reduce",
    });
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
        constructor(){sockets.push(this);setTimeout(()=>{
          this.readyState=1;this.onopen?.({});
        },0);}
        send(s){this.sent.push(JSON.parse(s));}
        close(){this.readyState=3;this.onclose?.({code:1000});}
        emit(x){this.onmessage?.({data:JSON.stringify(x)});}
      }
      window.__v72Sockets=sockets;
      window.WebSocket=FakeSocket;
    },fixture.req.endTime);
    await ctx.route("https://api.hyperliquid.xyz/info",route=>{
      const req=route.request().postDataJSON();
      if(req?.type==="meta")return route.fulfill({contentType:"application/json",
        body:JSON.stringify({universe:["BTC","ETH","SOL"].map(name=>({name}))})});
      if(req?.type==="spotMeta")return route.fulfill({contentType:"application/json",
        body:JSON.stringify({tokens:[],universe:[]})});
      if(req?.type==="allMids")return route.fulfill({contentType:"application/json",
        body:JSON.stringify({BTC:"77080",ETH:"1000",SOL:"100"})});
      if(req?.type==="candleSnapshot" && req.req.coin==="BTC" && req.req.interval==="4h")
        return route.fulfill({contentType:"application/json",body:btc});
      return route.fulfill({status:503,body:"Outside recorded fixture"});
    });
    const page=await ctx.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(address+"/");
    await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:16000});
    const bars=await page.locator(".v10-chart").getAttribute("data-bars");
    const rail=page.locator("[data-v54-live-market]");
    await rail.locator(".v54-expand").click();
    await rail.getByRole("button",{name:"Контекст"}).click();
    const panel=rail.locator("[data-v72-decision-passport]");
    await panel.waitFor();
    assert.equal(await panel.getAttribute("data-v72-passport-state"),"WITHHELD");
    const ledger=panel.locator("[data-v189-observation-ledger]");
    await ledger.locator("summary").click();
    const record=panel.getByRole("button",{name:"Зафиксировать наблюдение"});
    assert.equal(await record.isDisabled(),true);
    await page.waitForFunction(()=>window.__v72Sockets?.some(s=>s.sent.length===2),
      null,{timeout:10000});
    await page.evaluate(()=>{
      const s=window.__v72Sockets.at(-1),n=Date.now();
      s.emit({channel:"trades",data:[
        {coin:"BTC",side:"B",px:"77080",sz:"2",time:n-300,tid:7201},
        {coin:"BTC",side:"B",px:"77081",sz:"2",time:n-290,tid:7202},
        {coin:"BTC",side:"B",px:"77082",sz:"2",time:n-280,tid:7203},
      ]});
      for(const dt of [1600,1000,400]){
        s.emit({channel:"l2Book",data:{coin:"BTC",time:n-dt,levels:[
          [{px:"77080",sz:"300"},{px:"77050",sz:"50"}],
          [{px:"77100",sz:"260"},{px:"77130",sz:"35"}],
        ]}});
      }
    });
    await page.waitForFunction(()=>{
      const el=document.querySelector("[data-v72-decision-passport]");
      return el?.getAttribute("data-v72-passport-state")==="OBSERVED";
    },null,{timeout:10000});
    assert.equal(await record.isEnabled(),true);
    await record.click();
    assert.equal(await panel.locator(".v72-ledger-record").count(),1);
    assert.equal(await panel.locator('[data-v72-outcome-state="PENDING"]').count(),1);
    assert.equal(await record.isDisabled(),true,"duplicate candle snapshots cannot be recorded");
    assert.match(await panel.innerText(),/ПОТОК И СТАКАН СВЕРЕНЫ/);
    assert.doesNotMatch(await panel.innerText(),/НЕ ПОДКЛЮЧЕНО/);
    const bounds=await panel.boundingBox();
    assert.ok(bounds && bounds.x>=0 && bounds.x+bounds.width<=width+4,
      "V72 passport must not overflow mobile viewport");
    await ctx.setOffline(true);
    await page.waitForFunction(()=>document.querySelector("[data-v72-decision-passport]")
      ?.getAttribute("data-v72-passport-state")==="WITHHELD",null,{timeout:10000});
    assert.equal(await record.isDisabled(),true);
    assert.equal(await page.locator(".v10-chart").getAttribute("data-bars"),bars);
    assert.deepEqual(errors,[]);
    console.log("PASS V72 "+width+"px: live-only capture, one pending receipt, offline withheld, chart intact");
    await ctx.close();
  }
}finally{await browser?.close();server.kill("SIGTERM");}
