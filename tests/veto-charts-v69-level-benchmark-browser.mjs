import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

const root=fileURLToPath(new URL("../",import.meta.url));
const fixture=JSON.parse(readFileSync(root+"tests/fixtures/charts-hyperliquid-request.json","utf8"));
const btc=readFileSync(root+"tests/fixtures/charts-hyperliquid-btc-4h.json","utf8");
const address="http://127.0.0.1:4399";
const server=spawn(process.execPath,[root+"node_modules/vite/bin/vite.js","preview",
  "--config","review/charts/vite.config.ts","--host","127.0.0.1",
  "--port","4399","--strictPort"],{cwd:root,stdio:["ignore","pipe","pipe"]});
let browser;
const stderr=[];server.stderr.on("data",v=>stderr.push(String(v)));
try {
  let ready=false;
  for(let i=0;i<100;i++){
    try{ready=(await fetch(address)).ok;}catch{}
    if(ready)break;
    await new Promise(r=>setTimeout(r,100));
  }
  assert.ok(ready,"V69 requires an actually built static chart preview: "+stderr.join(""));
  browser=await chromium.launch({
    executablePath:process.env.VETO_CHROMIUM_EXECUTABLE||undefined,
    headless:true,args:["--no-sandbox","--disable-dev-shm-usage"],
  });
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
      class FakeSocket{
        readyState=0;onopen=null;onmessage=null;onclose=null;onerror=null;
        constructor(){setTimeout(()=>{this.readyState=1;this.onopen?.({});},0);}
        send(){}close(){this.readyState=3;this.onclose?.({code:1000});}
      }
      window.WebSocket=FakeSocket;
    },fixture.req.endTime);
    await context.route("https://api.hyperliquid.xyz/info",route=>{
      const request=route.request().postDataJSON();
      if(request?.type==="meta")return route.fulfill({contentType:"application/json",
        body:JSON.stringify({universe:["BTC","ETH","SOL"].map(name=>({name}))})});
      if(request?.type==="spotMeta")return route.fulfill({contentType:"application/json",
        body:JSON.stringify({tokens:[],universe:[]})});
      if(request?.type==="allMids")return route.fulfill({contentType:"application/json",
        body:JSON.stringify({BTC:"2500",ETH:"1000",SOL:"100"})});
      if(request?.type==="candleSnapshot" && request.req.coin==="BTC" && request.req.interval==="4h")
        return route.fulfill({contentType:"application/json",body:btc});
      return route.fulfill({status:503,body:"Outside recorded fixture"});
    });
    const page=await context.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(address+"/");
    await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:14000});
    const chart=page.locator(".v10-chart");
    const before=await chart.getAttribute("data-bars");
    const live=page.locator("[data-v54-live-market]");
    await live.locator(".v54-expand").click();
    await live.getByRole("button",{name:"Проверка"}).click();
    const lab=page.locator("[data-v69-research]");
    await lab.waitFor({state:"visible",timeout:15000});
    const status=await lab.getAttribute("data-v69-status");
    assert.notEqual(status,"WITHHELD",
      "recorded BTC 4h closed candles should produce a research-only report");
    assert.match(await lab.innerText(),/ИСТОРИЧЕСКАЯ РЕКОНСТРУКЦИЯ/);
    assert.equal(await lab.locator("[data-v69-method]").count(),3);
    if(status!=="REPORTABLE"){
      const rows=lab.locator('[data-v189-sample-state="COLLECTING"]');
      assert.ok(await rows.count()>0,"small samples must show denominators");
      assert.match(await rows.first().innerText(),/исходов/);
    }
    assert.equal(await chart.getAttribute("data-bars"),before,
      "research must not change verified chart candles");
    const bounds=await lab.boundingBox();
    assert.ok(bounds && bounds.x>=0 && bounds.x+bounds.width<=width+2,
      "research panel stays inside viewport");
    assert.deepEqual(errors,[]);
    console.log("PASS V69 "+width+"px: lazy historical report, source labels, unchanged chart");
    await context.close();
  }
}finally{await browser?.close();server.kill("SIGTERM");}
