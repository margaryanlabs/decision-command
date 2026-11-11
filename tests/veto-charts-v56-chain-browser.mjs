import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

const root=fileURLToPath(new URL("../",import.meta.url));
const fixture=JSON.parse(readFileSync(root+"tests/fixtures/charts-hyperliquid-request.json","utf8"));
const btc=readFileSync(root+"tests/fixtures/charts-hyperliquid-btc-4h.json","utf8");
const address="http://127.0.0.1:4386";
const server=spawn(process.execPath,[root+"node_modules/vite/bin/vite.js","preview",
  "--config","review/charts/vite.config.ts","--host","127.0.0.1",
  "--port","4386","--strictPort"],{cwd:root,stdio:["ignore","pipe","pipe"]});
const stderr=[];server.stderr.on("data",v=>stderr.push(String(v)));
let browser;
try{
  let ready=false;
  for(let i=0;i<100;i++){
    try{ready=(await fetch(address)).ok}catch{}
    if(ready)break;
    await new Promise(r=>setTimeout(r,100));
  }
  assert.ok(ready,"V56 preview unavailable "+stderr.join(""));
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
      window.__v56TestSockets=registry;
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
    // Explicitly mocked *public pipeline health*; not an invented Decision
    // Engine verdict. Static Render itself has no API handler, so production
    // claims remain unavailable unless a genuine backend responds.
    await context.route("**/api/veto-public-pipeline-health?symbol=BTC",route=>{
      const stages=Object.fromEntries(["orderbook","features","market","decision"].map(stage=>
        [stage,{status:"LIVE",observedAt:new Date(fixture.req.endTime-100).toISOString(),
          evidenceAgeMs:100,projectionAgeMs:100}]));
      return route.fulfill({contentType:"application/json",
        body:JSON.stringify({
          kind:"VETO_PUBLIC_PIPELINE_HEALTH_V1",
          source:"PUBLIC_VETO_DATA_HEALTH_LATEST",
          status:"CURRENT",checkedAt:new Date(fixture.req.endTime-100).toISOString(),
          authorizesTrade:false,liveExchangeQuoteVerified:false,
          assets:[{symbol:"BTC",diagnosis:"CURRENT",authorizesTrade:false,stages}],
        })});
    });
    const page=await context.newPage(),failures=[];
    page.on("pageerror",e=>failures.push(e.message));
    await page.goto(address+"/veto-charts/");
    await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:14000});
    const chart=page.locator(".v10-chart"),bars=await chart.getAttribute("data-bars");
    const rail=page.locator("[data-v54-live-market]");
    await rail.waitFor();
    await page.waitForFunction(()=>window.__v56TestSockets?.some(s=>s.sent?.length===2),null,
      {timeout:10000});
    const subs=await page.evaluate(()=>window.__v56TestSockets.at(-1).sent);
    assert.deepEqual(subs.map(x=>x.subscription.type),["trades","l2Book"]);
    assert.ok(subs.every(x=>x.subscription.coin==="BTC"));
    assert.equal(await rail.locator(".v54-details").count(),0,
      "Professional market pane remains collapsed by default");
    await page.evaluate(()=>{
      const s=window.__v56TestSockets.at(-1),time=Date.now()-100;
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
    // Verify that VETO Pulse uses two independent current sources, not one print.
    await page.evaluate(()=>{
      const s=window.__v56TestSockets.at(-1),time=Date.now()-99;
      s.emit({channel:"trades",data:[
        {coin:"BTC",side:"B",px:"2500",sz:"40",time,tid:1003},
        {coin:"BTC",side:"B",px:"2500",sz:"45",time:time+1,tid:1004},
      ]});
    });
    await rail.getByRole("button",{name:"Поток",exact:true}).click();
    await page.waitForFunction(()=>document.querySelector("[data-v55-pulse]")
      ?.getAttribute("data-v55-pulse")==="BUY_ALIGNED",null,{timeout:8000});
    assert.equal(await rail.locator('[data-v55-current="true"]').count(),2);
    await page.evaluate(()=>{
      const s=window.__v56TestSockets.at(-1),time=Date.now()-97;
      s.emit({channel:"l2Book",data:{coin:"BTC",time,
        levels:[[{px:"2499",sz:"10"}],[{px:"2501",sz:"400"}]]}});
    });
    await page.waitForFunction(()=>document.querySelector("[data-v55-pulse]")
      ?.getAttribute("data-v55-pulse")==="DIVERGENT",null,{timeout:8000});
    await page.evaluate(()=>{
      const s=window.__v56TestSockets.at(-1),time=Date.now()-101;
      s.emit({channel:"l2Book",data:{coin:"BTC",time,
        levels:[[{px:"2499",sz:"900"}],[{px:"2501",sz:"1"}]]}});
    });
    assert.equal(await rail.locator("[data-v55-pulse]").getAttribute("data-v55-pulse"),
      "DIVERGENT","old out-of-order book cannot overwrite current observation");
    await rail.getByRole("button",{name:"Контекст",exact:true}).click();
    const chain=rail.locator("[data-v56-decision-chain]");
    await chain.waitFor();
    await page.waitForFunction(()=>document.querySelector("[data-v56-decision-chain]")
      ?.getAttribute("data-v56-pipeline")==="CURRENT",null,{timeout:8000});
    assert.equal(await chain.getAttribute("data-v56-chain-state"),"CONFLICT",
      "Fresh pipeline health cannot erase an observed trades-vs-L2 divergence");
    assert.match(await chain.innerText(),/VETO \/ DECISION CHAIN/);
    assert.match(await chain.innerText(),/3\/3/);
    assert.equal(await chain.locator("[data-v56-chart]").getAttribute("data-v56-chart"),"VERIFIED");
    assert.equal(await chain.locator("[data-v56-flow]").getAttribute("data-v56-flow"),"VERIFIED");
    assert.equal(await chain.locator("[data-v56-pipeline-row]").getAttribute("data-v56-pipeline-row"),"VERIFIED");
    // V57: explicit user action, lazy chunk, no fake server heartbeat or
    // backfilled notifications. The static preview has no live DB worker.
    await chain.getByRole("button",{name:"Проверить серверный Sentinel"}).click();
    const serverSentinel=chain.locator("[data-v57-sentinel]");
    await serverSentinel.waitFor({timeout:12000});
    assert.equal(await serverSentinel.getAttribute("data-v57-server"),"UNVERIFIED");
    await serverSentinel.locator(".v57-journal-toggle").click();
    await serverSentinel.locator(".v57-journal-body").waitFor();
    assert.match(await serverSentinel.innerText(),/Фоновая работа не подтверждена|Нет свежего подтверждения/);
    assert.equal(await chart.getAttribute("data-bars"),bars,
      "Optional Sentinel journal must never change the candle chart");
    // Return to Flow; the existing V55 integrity checks still exercise book
    // and connection revocation after the read-only health projection.
    await rail.getByRole("button",{name:"Поток",exact:true}).click();
    await rail.getByRole("button",{name:"Стакан"}).click();
    await rail.locator("[data-v54-book] .v54-book-side").first().waitFor();
    assert.equal(await rail.locator("[data-v54-book] .v54-book-side").count(),2);
    // A dropped connection revokes both source receipts and all interim agreement.
    await page.evaluate(()=>window.__v56TestSockets.at(-1).close());
    await page.waitForFunction(()=>document.querySelectorAll(
      '[data-v54-live-market] [data-v55-current="true"]').length===0,null,{timeout:8000});
    assert.notEqual(await rail.getAttribute("data-v54-feed-state"),"LIVE");
    // VETO Pulse is intentionally scoped to the Flow tab, not the Book tab.
    await rail.getByRole("button",{name:"Поток",exact:true}).click();
    assert.equal(await rail.locator("[data-v55-pulse]").getAttribute("data-v55-pulse"),
      "UNAVAILABLE");
    assert.equal(await chart.getAttribute("data-bars"),bars,
      "Live observations must not mutate the verified candle chart");
    assert.deepEqual(failures,[]);
    console.log("PASS V56 "+width+"px: verified closed candles + observed flow + read-only health, source-scoped, no order rights");
    await context.close();
  }
}finally{await browser?.close();server.kill("SIGTERM");}
