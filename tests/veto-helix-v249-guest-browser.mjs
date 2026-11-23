#!/usr/bin/env node
/**
 * V249 — isolated read-only Chromium acceptance of the *guest* HELIX page.
 * Run against a locally built SSR app with browser-safe public QA configuration.
 * No login, payment, exchange connections or state-changing requests.
 */
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdirSync} from "node:fs";
import {chromium} from "playwright";

mkdirSync("qa-artifact",{recursive:true});
const port=18459;
const base="http://127.0.0.1:"+port+"/helix-private";
const server=spawn(process.execPath,[".output/server/index.mjs"],{
 cwd:process.cwd(),
 env:{...process.env,HOST:"127.0.0.1",PORT:String(port),
   VETO_CHARTS_REAL_TRADING_ENABLED:"false",
   VETO_CHARTS_REAL_TRADING_RELEASE_APPROVED:"false",
   VETO_CHARTS_BINANCE_SPOT_AUTOMATION_ENABLED:"false",
   VETO_CHARTS_FUTURES_AUTOMATION_ENABLED:"false"},
 stdio:["ignore","pipe","pipe"],
});
let startup="";
server.stdout.on("data",d=>{startup=(startup+d.toString()).slice(-5000);});
server.stderr.on("data",d=>{startup=(startup+d.toString()).slice(-5000);});
let browser;
try{
 const deadline=Date.now()+35000;let ready=false;
 while(Date.now()<deadline){
  if(server.exitCode!==null)break;
  try{const response=await fetch(base,{signal:AbortSignal.timeout(2200)});if(response.ok){ready=true;break;}}catch{}
  await new Promise(done=>setTimeout(done,350));
 }
 assert.ok(ready,"HELIX SSR failed to start: "+startup);
 browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
 const context=await browser.newContext({locale:"en-US",colorScheme:"dark",reducedMotion:"reduce"});
 const page=await context.newPage();
 const errors=[];
 page.on("pageerror",error=>errors.push(error.message));
 await page.route("**/*",route=>{
  const method=route.request().method().toUpperCase();
  if(method==="GET"||method==="HEAD")return route.continue();
  return route.abort("blockedbyclient");
 });
 for(const width of [320,344,360,375,390,430,600,700,733,768,820,1024,1440]){
  await page.setViewportSize({width,height:width<500?860:900});
  const response=await page.goto(base,{waitUntil:"domcontentloaded",timeout:28000});
  assert.ok(response?.ok(),"HELIX guest route HTTP error at "+width);
  const guest=page.locator("[data-helix-guest-v249]");
  await guest.waitFor({state:"visible",timeout:16000});
  assert.equal(await page.locator("[data-helix-live-terminal]").count(),0,
    "Live terminal must not appear in guest view: "+width);
  assert.equal(await page.locator("[data-helix-execution-evidence]").count(),0);
  assert.equal(await page.locator(".vh249-chapter").count(),5);
  const overflow=await page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body?.scrollWidth??0)-document.documentElement.clientWidth);
  assert.ok(overflow<=8,"HELIX guest overflow at "+width+"px: "+overflow);
  if(width===390||width===1440)await page.screenshot({path:"qa-artifact/helix-v249-guest-"+width+".png",fullPage:true});
  console.log("PASS HELIX V249 guest "+width+"px; overflow "+overflow+"px");
 }
 const hero=page.locator("#vh249-title");
 assert.match(await hero.innerText(),/Intelligence\s+before execution/);
 assert.equal(await page.locator('.vh249-cta[href="#vh249-process"]').count(),1);
 assert.equal(await page.locator('.vh249-offer a[href="/billing?plan=HELIX"]').count(),1);
 await page.locator(".vh249-chapter").nth(3).click();
 assert.equal(await page.locator('.vh249-chapter[aria-pressed="true"]').count(),1);
 assert.equal(await page.locator('.vh249-theatre[data-scene="control"]').count(),1);
 await page.locator(".vh249-next").click();
 assert.equal(await page.locator('.vh249-theatre[data-scene="execute"]').count(),1);
 console.log("PASS guest decision interaction, access CTA and protected workspace boundaries");
 // Language persistence uses the existing VETO locale contract, never mocked translation props.
 await page.evaluate(()=>localStorage.setItem("veto-locale","ru"));
 await page.reload({waitUntil:"domcontentloaded"});
 await page.locator("[data-helix-guest-v249]").waitFor({state:"visible",timeout:16000});
 await page.getByRole("heading",{name:/Интеллект до\s+исполнения/}).waitFor({state:"visible"});
 await page.locator(".vh249-chapter").nth(2).click();
 assert.equal(await page.locator('.vh249-theatre[data-scene="challenge"]').count(),1);
 assert.equal((await page.locator(".vh249-flow > span").nth(1).locator("small").innerText()).trim(),"ПРОВЕРКА");
 await page.setViewportSize({width:390,height:844});
await page.screenshot({path:"qa-artifact/helix-v249-guest-ru-390.png",fullPage:true});
 assert.deepEqual(errors,[],"Unexpected page JS exception(s)");
 console.log("PASS guest EN/RU and reduced-motion Chromium; zero state-changing requests allowed");
} finally {
 if(browser)await browser.close().catch(()=>{});
 if(server.exitCode===null)server.kill("SIGTERM");
}
