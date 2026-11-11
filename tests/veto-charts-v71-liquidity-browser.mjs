import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

const root=fileURLToPath(new URL("../",import.meta.url));
const fixture=JSON.parse(readFileSync(root+"tests/fixtures/charts-hyperliquid-request.json","utf8"));
const btc=readFileSync(root+"tests/fixtures/charts-hyperliquid-btc-4h.json","utf8");
const address="http://127.0.0.1:4401";
const server=spawn(process.execPath,[root+"node_modules/vite/bin/vite.js","preview",
  "--config","review/charts/vite.config.ts","--host","127.0.0.1",
  "--port","4401","--strictPort"],{cwd:root,stdio:["ignore","pipe","pipe"]});
let browser;
const stderr=[];server.stderr.on("data",v=>stderr.push(String(v)));
try{
  let ready=false;
  for(let i=0;i<100;i++){
    try{ready=(await fetch(address)).ok;}catch{}
    if(ready)break;
    await new Promise(r=>setTimeout(r,100));
  }
  assert.ok(ready,"V71 browser must test actual source-pinned build: "+stderr.join(""));
  browser=await chromium.launch({executablePath:process.env.VETO_CHROMIUM_EXECUTABLE||undefined,
    headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
  for(const width of [390,1440]){
    const ctx=await browser.newContext({viewport:{width,height:900},isMobile:width<700,
      hasTouch:width<700,reducedMotion:"reduce"});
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
      window.__v71Sockets=sockets;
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
    await page.goto(address+"/veto-charts/");
    await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:16000});
    const chart=page.locator(".v10-chart");
    const bars=await chart.getAttribute("data-bars");
    const rail=page.locator("[data-v54-live-market]");
    await rail.locator(".v54-expand").click();
    await rail.getByRole("button",{name:"Стакан"}).click();
    const liquidity=page.locator("[data-v71-liquidity]");
    await liquidity.waitFor();
    assert.equal(await liquidity.getAttribute("data-v71-liquidity-state"),"WITHHELD");
    await page.waitForFunction(()=>window.__v71Sockets?.some(s=>s.sent.length===2),
      null,{timeout:10000});
    await page.evaluate(()=>{
      const socket=window.__v71Sockets.at(-1), now=Date.now();
      const snapshot=(time,addOneOff=false)=>({
        channel:"l2Book",data:{
          coin:"BTC",time,levels:[
            [
              {px:"77080",sz:"300"},
              ...(addOneOff?[{px:"77070",sz:"1000"}]:[]),
              {px:"77050",sz:"50"},
            ],
            [{px:"77100",sz:"260"},{px:"77130",sz:"35"}],
          ],
        },
      });
      socket.emit(snapshot(now-1800));
      socket.emit(snapshot(now-1100));
      socket.emit(snapshot(now-300,true));
    });
    await page.waitForFunction(()=>document.querySelector("[data-v71-liquidity]")?.getAttribute("data-v71-liquidity-state")==="OBSERVED",
      null,{timeout:10000});
    const output=await liquidity.innerText();
    assert.match(output,/VETO \/ LIQUIDITY CONTEXT/);
    assert.match(output,/Повторяющиеся ценовые уровни/);
    assert.match(output,/77,080/);
    assert.match(output,/77,100/);
    assert.doesNotMatch(output,/77,070/,
      "one-off large bid must not be labeled repeated");
    assert.match(output,/НЕ карта стопов или ликвидаций/);
    assert.equal(await chart.getAttribute("data-bars"),bars,
      "book evidence must not modify OHLCV source");
    const rect=await liquidity.boundingBox();
    assert.ok(rect && rect.x>=0 && rect.x+rect.width<=width+3,
      "liquidity stays within viewport");
    await ctx.setOffline(true);
    await page.waitForFunction(()=>document.querySelector("[data-v71-liquidity]")?.getAttribute("data-v71-liquidity-state")==="WITHHELD",
      null,{timeout:10000});
    assert.equal(await chart.getAttribute("data-bars"),bars);
    assert.deepEqual(errors,[]);
    console.log("PASS V71 "+width+"px: 3-source L2 snapshots, no one-off wall, offline fail-close");
    await ctx.close();
  }
}finally{await browser?.close();server.kill("SIGTERM");}
