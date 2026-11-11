import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

const root=fileURLToPath(new URL("../",import.meta.url));
const fixture=JSON.parse(readFileSync(root+"tests/fixtures/charts-hyperliquid-request.json","utf8"));
const btc=readFileSync(root+"tests/fixtures/charts-hyperliquid-btc-4h.json","utf8");
const url="http://127.0.0.1:4400";
const server=spawn(process.execPath,[root+"node_modules/vite/bin/vite.js","preview",
  "--config","review/charts/vite.config.ts","--host","127.0.0.1",
  "--port","4400","--strictPort"],{cwd:root,stdio:["ignore","pipe","pipe"]});
let browser;
const stderr=[];server.stderr.on("data",b=>stderr.push(String(b)));
try{
  let ready=false;
  for(let i=0;i<100;i++){
    try{ready=(await fetch(url)).ok;}catch{}
    if(ready)break;
    await new Promise(r=>setTimeout(r,100));
  }
  assert.ok(ready,"V70 browser must use a real built review: "+stderr.join(""));
  browser=await chromium.launch({executablePath:process.env.VETO_CHROMIUM_EXECUTABLE||undefined,
    headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
  for(const width of [390,1440]){
    const context=await browser.newContext({
      viewport:{width,height:900},isMobile:width<700,
      hasTouch:width<700,reducedMotion:"reduce",
    });
    await context.addInitScript(clock=>{
      Date.now=()=>clock;
      localStorage.setItem("veto-locale","ru");
      localStorage.setItem("veto-terminal-v19-theme","dark");
      localStorage.setItem("veto-charts-workspace-v10",JSON.stringify({
        symbol:"BTC",interval:"4h",views:{"BTC:4h":{
          mode:"intelligence",layers:["levels","structure"],
          viewport:{count:48,endTime:null,futureBars:8},selectedId:null}},
      }));
      class FakeSocket {
        readyState=0;onopen=null;onmessage=null;onclose=null;onerror=null;
        constructor(){setTimeout(()=>{this.readyState=1;this.onopen?.({});},0);}
        send(){}close(){this.readyState=3;this.onclose?.({code:1000});}
      }
      window.WebSocket=FakeSocket;
    },fixture.req.endTime);
    await context.route("https://api.hyperliquid.xyz/info",route=>{
      const body=route.request().postDataJSON();
      if(body?.type==="meta")return route.fulfill({contentType:"application/json",
        body:JSON.stringify({universe:["BTC","ETH","SOL"].map(name=>({name}))})});
      if(body?.type==="spotMeta")return route.fulfill({contentType:"application/json",
        body:JSON.stringify({tokens:[],universe:[]})});
      if(body?.type==="allMids")return route.fulfill({contentType:"application/json",
        body:JSON.stringify({BTC:"2500",ETH:"1234",SOL:"100"})});
      if(body?.type==="candleSnapshot" && body.req.coin==="BTC" && body.req.interval==="4h")
        return route.fulfill({contentType:"application/json",body:btc});
      return route.fulfill({status:503,body:"Outside recorded fixture"});
    });
    const page=await context.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(url+"/veto-charts/");
    await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:15000});
    const chart=page.locator(".v10-chart");
    const count=await chart.getAttribute("data-bars");
    assert.ok(Number(count)>=40);
    const candidate=page.locator('[data-v58-level]:not(:disabled)');
    assert.ok(await candidate.count()>0);
    await candidate.first().click();
    const lens=page.locator(".v17-lens-explanation");
    await lens.waitFor({state:"visible",timeout:9000});
    const passport=lens.locator("[data-v70-passport]");
    await passport.waitFor();
    assert.equal(await passport.getAttribute("data-v70-proof-state"),"CONFIRMED");
    const content=await passport.innerText();
    for(const token of ["ПАСПОРТ ДОКАЗАТЕЛЬСТВА","ПОДТВЕРЖДЕНО","Опоры","Подтверждено","Срез",
      "Hyperliquid/candleSnapshot","Закрытые свечи"])
      assert.ok(content.includes(token),"Missing proof "+token);
    assert.equal(await chart.getAttribute("data-bars"),count);
    await lens.locator("[data-v65-lens-expand]").click();
    const rect=await lens.boundingBox();
    assert.ok(rect && rect.x>=0 && rect.x+rect.width<=width+3);
    assert.ok(rect && rect.y>=0 && rect.y+rect.height<=900);
    assert.deepEqual(errors,[],"V70 Lens did not trigger page errors");
    console.log("PASS V70 "+width+"px: verified passport, provenance, intact candle chart");
    await context.close();
  }
}finally{await browser?.close();server.kill("SIGTERM");}
