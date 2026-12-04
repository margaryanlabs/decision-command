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
  assert.equal(await page.locator("[data-helix-visual-story]").count(),1);
  assert.equal(await page.locator(".vh250-layer-index button").count(),4);
  const overflow=await page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body?.scrollWidth??0)-document.documentElement.clientWidth);
  assert.ok(overflow<=8,"HELIX guest overflow at "+width+"px: "+overflow);
  if(width===390||width===1440)await page.screenshot({path:"qa-artifact/helix-v249-guest-"+width+".png",fullPage:true});
  console.log("PASS HELIX V249 guest "+width+"px; overflow "+overflow+"px");
 }
 const hero=page.locator("#vh249-title");
 assert.match(await hero.innerText(),/Intelligence\s+before execution/);
 assert.equal(await page.locator('.vh249-cta[href="#vh249-process"]').count(),1);
 assert.equal(await page.locator('.vh249-offer a[href="/billing?plan=HELIX"]').count(),1);
 // Each selectable stage must mount its OWN illustration, not move a dot
 // on a single decorative graph. The last stage retains its real-venue gate story.
 const ids=["observe","research","challenge","control","execute"];
 for(let i=0;i<ids.length;i++){
  await page.locator(".vh249-chapter").nth(i).click();
  assert.equal(await page.locator('.vh249-chapter[aria-pressed="true"]').count(),1);
  assert.equal(await page.locator('[data-helix-visual-story="'+ids[i]+'"]').count(),1);
 }
 await page.locator(".vh249-chapter").nth(3).click();
 await page.locator(".vh249-next").click();
 assert.equal(await page.locator('[data-helix-visual-story="execute"]').count(),1);
 await page.locator(".vh250-layer-index button").nth(2).click();
 assert.equal(await page.locator(".vh249-inside-art[data-layer-active='2']").count(),1);
 assert.equal(await page.locator(".vh250-layer-index button[aria-pressed='true']").count(),1);
 assert.match(await page.locator(".vh250-layer-caption").innerText(),/Risk Mandate/);
 // V248's original spinning orbit must NOT bleed into the guest's hero.
 await page.emulateMedia({reducedMotion:"no-preference"});
 const motion=await page.evaluate(()=>{
  const style=(selector,pseudo)=>getComputedStyle(document.querySelector(selector),pseudo);
  return {
   orbital:style(".vh249-hero-visual .vh248-orbit-motion").animationName,
   sceneDuration:style(".vh250-wire").animationIterationCount,
   heroTitle:style(".vh249-hero h1").animationName,
   heroTitleIterations:style(".vh249-hero h1").animationIterationCount,
   sphere:style(".vh249-hero-visual .vh248-sphere").animationName,
   sphereIterations:style(".vh249-hero-visual .vh248-sphere").animationIterationCount,
   mesh:style(".vh249-hero-visual .vh248-mesh-light").animationName,
   market:style(".vh251-flow-market").animationName,
   decision:style(".vh251-flow-decision").animationName,
   risk:style(".vh251-flow-risk").animationName,
   firstPulse:style(".vh251-flow-link-first","::after").animationName,
   secondPulse:style(".vh251-flow-link-second","::after").animationName,
   firstPulseIterations:style(".vh251-flow-link-first","::after").animationIterationCount,
   secondPulseIterations:style(".vh251-flow-link-second","::after").animationIterationCount
  };
 });
 assert.equal(motion.orbital,"none","Legacy perpetual orbit leaked into HELIX guest hero");
 assert.equal(motion.sceneDuration,"1","Decision stage animation must run once");
 assert.equal(motion.heroTitle,"vh251-reveal");
 assert.equal(motion.heroTitleIterations,"1");
 assert.equal(motion.sphere,"vh251-sphere-idle");
 assert.equal(motion.sphereIterations,"infinite","Orb must remain a very low-amplitude idle");
 assert.equal(motion.mesh,"vh251-mesh-idle");
 assert.deepEqual([motion.market,motion.decision,motion.risk],Array(3).fill("vh251-node-emphasis"));
 assert.equal(motion.firstPulse,"vh251-signal-pass");
 assert.equal(motion.secondPulse,"vh251-signal-pass");
 assert.equal(motion.firstPulseIterations,"1");
 assert.equal(motion.secondPulseIterations,"1");
 await page.emulateMedia({reducedMotion:"reduce"});
 const quiet=await page.evaluate(()=>({
  sphere:getComputedStyle(document.querySelector(".vh249-hero-visual .vh248-sphere")).animationName,
  heroTitle:getComputedStyle(document.querySelector(".vh249-hero h1")).animationName,
  firstPulse:getComputedStyle(document.querySelector(".vh251-flow-link-first"),"::after").animationName
 }));
 assert.equal(quiet.sphere,"none");
 assert.equal(quiet.heroTitle,"none");
 assert.equal(quiet.firstPulse,"none");
 console.log("PASS five unique decision scenes, four product layers, finite animation and protected workspace boundaries");
 // Language persistence uses the existing VETO locale contract, never mocked translation props.
 await page.evaluate(()=>localStorage.setItem("veto-locale","ru"));
 await page.reload({waitUntil:"domcontentloaded"});
 await page.locator("[data-helix-guest-v249]").waitFor({state:"visible",timeout:16000});
 await page.getByRole("heading",{name:/Интеллект до\s+исполнения/}).waitFor({state:"visible"});
 await page.locator(".vh249-chapter").nth(2).click();
 assert.equal(await page.locator('.vh249-theatre[data-scene="challenge"]').count(),1);
 assert.ok((await page.locator(".vh250-legend").innerText()).includes("Альтернатива"));
 assert.ok((await page.locator(".vh250-scene-note").innerText()).includes("не реальный торговый сигнал"));
 await page.setViewportSize({width:390,height:844});
await page.screenshot({path:"qa-artifact/helix-v249-guest-ru-390.png",fullPage:true});
 assert.deepEqual(errors,[],"Unexpected page JS exception(s)");
 console.log("PASS guest EN/RU and reduced-motion Chromium; zero state-changing requests allowed");
} finally {
 if(browser)await browser.close().catch(()=>{});
 if(server.exitCode===null)server.kill("SIGTERM");
}
