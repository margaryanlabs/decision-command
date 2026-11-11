import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

const root=fileURLToPath(new URL("../",import.meta.url));
const fixture=JSON.parse(readFileSync(root+"tests/fixtures/charts-hyperliquid-request.json","utf8"));
const btc=readFileSync(root+"tests/fixtures/charts-hyperliquid-btc-4h.json","utf8");
const address="http://127.0.0.1:4395";
const server=spawn(process.execPath,[root+"node_modules/vite/bin/vite.js","preview",
  "--config","review/charts/vite.config.ts","--host","127.0.0.1",
  "--port","4395","--strictPort"],{cwd:root,stdio:["ignore","pipe","pipe"]});
let browser;
const stderr=[];
server.stderr.on("data",v=>stderr.push(String(v)));
try{
  let ready=false;
  for(let i=0;i<100;i++){
    try{ready=(await fetch(address)).ok;}catch{/* preview boot */}
    if(ready)break;
    await new Promise(r=>setTimeout(r,100));
  }
  assert.ok(ready,"V65 must test a built source-pinned chart: "+stderr.join(""));
  browser=await chromium.launch({
    executablePath:process.env.VETO_CHROMIUM_EXECUTABLE||undefined,
    headless:true,args:["--no-sandbox","--disable-dev-shm-usage"],
  });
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
          viewport:{count:48,endTime:null,futureBars:8},selectedId:null}},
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
      return route.fulfill({status:503,body:"Outside recorded venue source"});
    });
    const page=await context.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(address+"/veto-charts/");
    await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:14000});
    const chart=page.locator(".v10-chart");
    const count=Number(await chart.getAttribute("data-bars"));
    assert.ok(count>=40,"V65 tests real recorded closed candles");
    const selected=page.locator('[data-v58-level]:not(:disabled)');
    assert.ok(await selected.count()>0,"fixture must offer a sourced S/R evidence level");
    await selected.first().click();
    const lens=page.locator('.v17-lens-explanation[data-v65-lens-expanded]');
    await lens.waitFor({state:"visible"});
    const toggle=lens.locator("[data-v65-lens-expand]");
    assert.equal(await toggle.getAttribute("aria-expanded"),"false");
    await toggle.click();
    assert.equal(await lens.getAttribute("data-v65-lens-expanded"),"true");
    assert.equal(await toggle.getAttribute("aria-expanded"),"true");
    const explanation=lens.locator(".v46-lens-summary > p").first();
    if(width<700){
      const display=await explanation.evaluate(el=>getComputedStyle(el).display);
      assert.equal(display,"block","full explanation must no longer be two-line-clamped");
      const bounds=await lens.boundingBox();
      assert.ok(bounds && bounds.x>=0 && bounds.x+bounds.width<=width+2);
      assert.ok(bounds && bounds.y>=0 && bounds.y+bounds.height<=900,
        "expanded proof remains inside phone viewport above dock");
    }
    assert.ok((await lens.locator(".v46-lens-invalidation").innerText()).length>0);
    await toggle.click();
    assert.equal(await toggle.getAttribute("aria-expanded"),"false");
    await lens.getByRole("button",{name:"Закрыть объяснение"}).click();

    if(width===390){
      // Mixed stream: one-finger pan begins, second contact arrives before
      // the next viewport frame, then both fingers change distance.
      // Selecting a level now fits its viewport and may reach the 20-bar
      // minimum. Start the pinch away from that boundary using real controls.
      await page.getByRole("button",{name:"Уменьшить масштаб",exact:true}).click();
      await page.getByRole("button",{name:"Уменьшить масштаб",exact:true}).click();
      const beforeCount=Number(await chart.getAttribute("data-bars"));
      assert.ok(beforeCount>20,"pinch starts above the minimum zoom boundary");
      await chart.scrollIntoViewIfNeeded();
      const rect=await chart.boundingBox();
      assert.ok(rect && rect.height>250);
      const a={id:1,x:Math.round(rect.x+rect.width*.35),
        y:Math.round(rect.y+rect.height*.42)};
      const b={id:2,x:a.x+84,y:a.y+6};
      const session=await context.newCDPSession(page);
      await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[a]});
      await session.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{...a,x:a.x+14,y:a.y+5}]});
      await session.send("Input.dispatchTouchEvent",{type:"touchStart",
        touchPoints:[{...a,x:a.x+14,y:a.y+5},b]});
      for(let step=1;step<=5;step++){
        await session.send("Input.dispatchTouchEvent",{type:"touchMove",
          touchPoints:[{...a,x:a.x+14-step*8,y:a.y+5},
            {...b,x:b.x+step*8,y:b.y}]});
        await new Promise(r=>setTimeout(r,18));
      }
      await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      await page.waitForFunction(prior=>
        Number(document.querySelector(".v10-chart")?.getAttribute("data-bars"))!==prior,
        beforeCount,{timeout:6000});
      assert.notEqual(Number(await chart.getAttribute("data-bars")),beforeCount,
        "two-finger gesture actually changes candle viewport count");
      assert.equal(await chart.getAttribute("data-v52-pointer-input"),"touch");
      // A complete gesture must not create a new user drawing or order.
      assert.equal(await page.locator("[data-drawing-id]").count(),0);
      const full=page.locator("[data-v52-market-read]");
      assert.equal(await full.getAttribute("data-market-state"),"LIVE");
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    }else{
      assert.ok(await page.locator("[data-v18-tabs]").isVisible());
    }
    assert.deepEqual(errors,[],"V65 touch/Lens without React errors");
    console.log("PASS V65 "+width+"px: evidence expansion and (mobile) pan to pinch");
    await context.close();
  }
}finally{await browser?.close();server.kill("SIGTERM");}
