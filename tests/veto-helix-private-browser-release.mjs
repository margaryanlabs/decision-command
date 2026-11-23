#!/usr/bin/env node
/**
 * Read-only real Chromium QA of the built HELIX SSR experience.
 * Run after npm run build:charts-server-v124 and
 * npx playwright install chromium --only-shell.
 *
 * No sign-in, checkout, exchange connections, paper trades or live orders.
 * Browser traffic permits only GET/HEAD requests. No synthetic prices or
 * user-specific records are passed to the real app.
 */
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {chromium} from "playwright";

const port=18456;
const url="http://127.0.0.1:"+port+"/helix-private";
const runtime=spawn(process.execPath,[".output/server/index.mjs"],{
  cwd:process.cwd(),
  env:{...process.env,HOST:"127.0.0.1",PORT:String(port),
    VETO_CHARTS_REAL_TRADING_ENABLED:"false",
    VETO_CHARTS_REAL_TRADING_RELEASE_APPROVED:"false",
    VETO_CHARTS_BINANCE_SPOT_AUTOMATION_ENABLED:"false",
    VETO_CHARTS_FUTURES_AUTOMATION_ENABLED:"false"},
  stdio:["ignore","pipe","pipe"],
});
let startup="";
runtime.stdout.on("data",d=>{startup+=(d.toString()).slice(-1300);});
runtime.stderr.on("data",d=>{startup+=(d.toString()).slice(-1300);});
const timeout=Date.now()+25_000;
let reachable=false;
while(Date.now()<timeout){
  if(runtime.exitCode!==null)break;
  try{
    const r=await fetch(url,{signal:AbortSignal.timeout(2200)});
    if(r.ok){reachable=true;break;}
  }catch{}
  await new Promise(resolve=>setTimeout(resolve,250));
}
let browser;
const findings=[];
const errors=[];
try{
  assert.ok(reachable,"HELIX SSR did not become available: "+startup.slice(-1200));
  browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
  const context=await browser.newContext({locale:"en-US",colorScheme:"dark",reducedMotion:"reduce"});
  const page=await context.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror",error=>{if(errors.length<15)errors.push(error.message);});
  await page.route("**/*",route=>{
    const method=route.request().method().toUpperCase();
    if(method==="GET"||method==="HEAD")return route.continue();
    return route.abort("blockedbyclient");
  });

  for(const width of [320,360,390,430,820,1440]){
    await page.setViewportSize({width,height:width<=430?840:900});
    const response=await page.goto(url,{waitUntil:"domcontentloaded",timeout:25000});
    assert.ok(response?.ok(),"HELIX request failed at "+width+": "+response?.status());
    await page.locator('[data-veto-helix-workspace]').waitFor({state:"visible"});
    await page.getByRole("heading",{name:"HELIX Private",exact:true}).first().waitFor({state:"visible"});
    await page.locator(".vhe-scale-number").waitFor({state:"visible"});
    const metric=(await page.locator(".vhe-scale-number").first().innerText()).replace(/\s/g,"");
    assert.equal(metric,"674,802,060","Historical research count wrong at "+width);
    // The auth provider initially shows a short "checking" state. Wait for
    // the final public Explorer, not just the shared loading wrapper.
    await page.locator("#vhp-explorer-title").waitFor({state:"visible",timeout:22000});
    const content=await page.locator(".vhp-explorer").innerText();
    assert.match(content,/Explore the intelligence|Research remains available|Research Explorer/i,
      "Public Explorer did not appear at "+width);
    const unauthorizedTradeActions=await page.locator(".vi-live-preview button,.vi-bot-emergency").filter({visible:true}).count();
    assert.equal(unauthorizedTradeActions,0,"Private trade controls visible to anonymous user");
    const widths=await page.evaluate(()=>({
      viewport:document.documentElement.clientWidth,
      scrollWidth:Math.max(document.documentElement.scrollWidth,document.body?.scrollWidth??0),
    }));
    const overflow=widths.scrollWidth-widths.viewport;
    assert.ok(overflow<=8,"Horizontal document overflow "+overflow+"px at "+width);
    findings.push({width,metric,overflow,guest:true});
    console.log("PASS HELIX browser "+width+"px: dated metric, guest Explorer, private controls hidden, overflow "+overflow+"px");
  }
  await page.setViewportSize({width:390,height:844});
  await page.goto(url,{waitUntil:"domcontentloaded"});
  await page.locator("#vhp-explorer-title").waitFor({state:"visible",timeout:22000});
  const browse=page.getByRole("button",{name:"Browse exchange markets"});
  await browse.waitFor({state:"visible"});
  await browse.click();
  const instruments=page.locator('[data-helix-market-universe]');
  await instruments.waitFor({state:"visible"});
  await instruments.getByLabel("Venue").selectOption("okx");
  await instruments.getByLabel("Market type").selectOption("coin_m");
  await instruments.getByText("Research only · live orders not certified").first().waitFor({state:"visible"});
  const matrix=instruments.locator(".vhp-market-matrix");
  await matrix.locator("summary").click();
  assert.equal(await matrix.locator("button").count(),9,"Missing 3×3 market matrix");
  await instruments.getByRole("textbox",{name:"Find instruments"}).fill("BTC");
  await instruments.getByRole("button",{name:"Search",exact:true}).click();
  assert.equal(await browse.getAttribute("aria-expanded"),"true");
  console.log("PASS HELIX public Markets: OKX coin-margin research classification, search, 9-cell coverage picker");
  assert.deepEqual(errors,[],"Unexpected browser page errors");
  console.log("PASS HELIX read-only browser QA "+findings.length+" viewports and guest market interaction");
}finally{
  if(browser)await browser.close().catch(()=>{});
  if(runtime.exitCode===null){runtime.kill("SIGTERM");}
}
