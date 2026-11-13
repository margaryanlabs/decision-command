#!/usr/bin/env node
/**
 * VETO Charts V151 integrated browser acceptance on the REAL isolated SSR QA.
 *
 * Uses an installed local Chromium; Playwright browser binaries may need an
 * operator-run `npx playwright install chromium` in a trusted QA runner.
 * Read-only guest navigation. No OTP, signup, private session, Paper control,
 * payment initiation, mock success, mutations or live trading.
 */
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {join,resolve} from "node:path";
import {chromium} from "playwright";

const defaultOrigin="https://veto-charts-v151-ssr-qa.onrender.com";
const rawOrigin=process.env["VETO_CHARTS_V151_BROWSER_ORIGIN"]??defaultOrigin;
const origin=new URL(rawOrigin);
assert.equal(origin.protocol,"https:","Browser QA requires HTTPS");
assert.equal(origin.pathname,"/","QA origin cannot supply arbitrary routes");
assert.ok(origin.hostname==="veto-charts-v151-ssr-qa.onrender.com" ||
    origin.hostname==="localhost" || origin.hostname==="127.0.0.1",
 "V151 browser QA must never target a production/merchant origin");
const base=origin.origin;
const outputDir=resolve(process.env["VETO_CHARTS_V151_BROWSER_ARTIFACT_DIR"]??".qa/v151");
await mkdir(outputDir,{recursive:true});
const routes=["/","/veto-charts/","/eye-lite/","/community/","/pricing/","/academy/","/account/","/billing/"];
const widths=[390,829,1440];
const results=[];
let browser;
try{
 browser=await chromium.launch({
  ...(process.env["VETO_CHROMIUM_EXECUTABLE"]?{executablePath:process.env["VETO_CHROMIUM_EXECUTABLE"]}:{}),
  headless:true,
  args:["--no-sandbox","--disable-dev-shm-usage","--enable-webgl","--use-gl=swiftshader"],
 });
 for(const width of widths){
  const mobile=width<1000;
  const ctx=await browser.newContext({
    viewport:{width,height:920},isMobile:mobile,hasTouch:mobile,
    reducedMotion:"reduce",
    locale:"ru-RU",
    ...(mobile?{userAgent:"Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Mobile Safari/537.36"}:{}),
  });
  for(const path of routes){
   const page=await ctx.newPage();
   const exceptions=[];
   page.on("pageerror",e=>exceptions.push(String(e.message).slice(0,180)));
   try{
    const response=await page.goto(base+path,{waitUntil:"domcontentloaded",timeout:45000});
    assert.ok(response&&response.status()===200,
      "HTTP route failed "+path+": "+(response?.status()??"NO_RESPONSE"));
    await page.waitForTimeout(1100);
    const content=await page.locator("body").innerText({timeout:16000});
    assert.ok(content.length>90,"Blank or incomplete page: "+path);
    assert.match(content,/VETO/i,"Wrong product/blank body: "+path);
    assert.ok(!/veto-home-hero/.test(await page.locator("body").getAttribute("class")??""),
      "Institutional landing must not replace consumer Charts");
    const geometry=await page.evaluate(()=>({
     viewport:document.documentElement.clientWidth,
     scroll:document.documentElement.scrollWidth,
     height:document.body.getBoundingClientRect().height,
    }));
    assert.ok(geometry.scroll<=width+10,
     "Horizontal overflow "+path+" width="+width+" scroll="+geometry.scroll);
    assert.equal(exceptions.length,0,"Browser page exceptions on "+path+": "+exceptions.join("; "));
    if(path==="/pricing/")
      assert.match(content,/Membership|Тариф|Plus|Pro/i,"Paid products not rendered");
    if(path==="/community/")
      assert.match(content,/Community|Сообщество|Research|Идеи/i,"Community not rendered");
    if(path==="/eye-lite/")
      assert.match(content,/EYE|VETO|Market|рынок/i,"Eye Lite not rendered");
    await page.screenshot({path:join(outputDir,
      (path==="/ "?"home":path.replaceAll("/","-").replace(/^-|-$/g,"")||"home")+"-"+width+".png"),
      fullPage:false,animations:"disabled"});
    results.push({path,width,status:"PASS"});
    console.log("PASS V151 browser guest "+width+"px "+path);
   }catch(e){
    results.push({path,width,status:"FAIL",reason:e instanceof Error?e.message.slice(0,230):"UNKNOWN"});
    console.error("FAIL V151 browser guest "+width+"px "+path+": "+
      (e instanceof Error?e.message.slice(0,230):"UNKNOWN"));
    process.exitCode=1;
   }finally{
    await page.close();
   }
  }
  await ctx.close();
 }
 const available=await fetch(base+"/api/vc-billing/availability",{
   method:"GET",cache:"no-store",redirect:"error",
   signal:AbortSignal.timeout(9000),
   headers:{accept:"application/json"},
 });
 assert.equal(available.status,200,"Gateway availability must be readable");
 const status=await available.json();
 assert.equal(status.ready,false,"Merchant must remain OFF in QA");
 assert.deepEqual(status.plans,[],"QA must never expose payable plans");
 console.log("PASS V151 browser acceptance: merchant remains OFF");
}catch(e){
 console.error("FAIL V151 browser boot or gateway audit: "+
  (e instanceof Error?e.message.slice(0,250):"UNKNOWN"));
 process.exitCode=1;
}finally{await browser?.close();}
const failed=results.filter(x=>x.status==="FAIL");
console.log("V151 browser acceptance: "+(results.length-failed.length)+"/"+results.length+
 " visited routes passed; "+failed.length+" failures; screenshots at "+outputDir);
if(failed.length)process.exitCode=1;
