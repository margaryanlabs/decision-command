#!/usr/bin/env node
/**
 * Anonymous, read-only visual layout acceptance against the actual VETO
 * Charts static QA artifact. No account, checkout, exchange or order actions.
 *
 * Setup: npm run build:charts-review && npx playwright install chromium --only-shell
 * Run:   node tests/veto-charts-responsive-browser.mjs
 */
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile, mkdir, writeFile} from "node:fs/promises";
import {existsSync, statSync} from "node:fs";
import {join, resolve, sep, extname} from "node:path";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";
const output=resolve(fileURLToPath(new URL("../dist/charts-review/",import.meta.url)));
assert.ok(existsSync(join(output,"index.html")),"Build the static Charts review first");
const mime={
  ".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",
  ".css":"text/css; charset=utf-8",".json":"application/json",
  ".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",
  ".jpg":"image/jpeg",".woff2":"font/woff2",".ico":"image/x-icon",
};
const server=createServer(async(req,res)=>{
  try{
    const raw=decodeURIComponent(new URL(req.url??"/","http://localhost").pathname);
    const destination=resolve(output,"."+raw);
    if(destination!==output && !destination.startsWith(output+sep)){
      res.writeHead(403);res.end();return;
    }
    const target=existsSync(destination)&&statSync(destination).isFile()
      ?destination:join(output,"index.html");
    const data=await readFile(target);
    res.writeHead(200,{"content-type":mime[extname(target)]??"application/octet-stream",
      "cache-control":"no-store"});
    res.end(data);
  }catch(error){res.writeHead(500);res.end(String(error));}
});
await new Promise((ok,bad)=>server.once("error",bad).listen(0,"127.0.0.1",ok));
const address=server.address();
assert.ok(address&&typeof address!=="string");
const origin="http://127.0.0.1:"+address.port;
const viewports=[
  {width:320,height:740,kind:"Fold closed"},
  {width:360,height:780,kind:"narrow phone"},
  {width:375,height:812,kind:"phone"},
  {width:390,height:844,kind:"phone"},
  {width:430,height:920,kind:"large phone"},
  {width:600,height:960,kind:"small tablet"},
  {width:700,height:1024,kind:"tablet portrait"},
  {width:820,height:1180,kind:"Fold open/tablet"},
  {width:1024,height:768,kind:"tablet landscape"},
  {width:1440,height:900,kind:"desktop"},
];
const routes=[
  {path:"/",name:"Landing"},
  {path:"/veto-charts",name:"Terminal"},
  {path:"/account",name:"Account"},
  {path:"/eye-lite",name:"Eye Lite"},
  {path:"/community",name:"Community"},
  {path:"/pricing",name:"Pricing"},
  {path:"/billing",name:"Billing"},
  {path:"/risk-check",name:"Risk Check"},
  {path:"/academy",name:"Academy"},
  {path:"/academy/book",name:"Academy Book"},
  {path:"/academy/foundation",name:"Foundation"},
  {path:"/academy/professional",name:"Professional"},
  {path:"/academy/quantitative",name:"Quantitative"},
  {path:"/support",name:"Support"},
  {path:"/login",name:"Login"},
  {path:"/register",name:"Registration"},
];
const imagesDir=join(output,"responsive-screenshots");
await mkdir(imagesDir,{recursive:true});
let browser;
const findings=[],jsErrors=[];
try{
  browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
  const context=await browser.newContext({viewport:{width:390,height:844},
    reducedMotion:"reduce",locale:"de-DE",colorScheme:"dark"});
  const page=await context.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror",error=>{
    if(jsErrors.length<30)jsErrors.push(error.message.slice(0,240));
  });
  // QA must never submit an authenticated mutation, email or exchange action.
  await page.route("**/*",route=>{
    const method=route.request().method().toUpperCase();
    if(method==="GET"||method==="HEAD")return route.continue();
    return route.abort("blockedbyclient");
  });
  for(const vp of viewports){
    await page.setViewportSize({width:vp.width,height:vp.height});
    for(const route of routes){
      const url=origin+route.path+"?lang=de";
      let error=null,measure=null;
      try{
        await page.goto(url,{waitUntil:"domcontentloaded",timeout:35000});
        await page.waitForTimeout(520);
        measure=await page.evaluate(()=>{
          const root=document.documentElement,body=document.body;
          const viewport=root.clientWidth;
          const pageWidth=Math.max(root.scrollWidth,body?.scrollWidth??0);
          const visible=element=>{
            const style=getComputedStyle(element),box=element.getBoundingClientRect();
            return style.display!=="none"&&style.visibility!=="hidden"&&box.width>0&&box.height>0;
          };
          const targets=[
            ".vc-lang", ".vi-nav-menu", ".vc-global-nav__account",
            ".v198-mobile-more-anchor > button",
            ".vel-market-browser-trigger > button",
            ".vcom-studio-actions button",
          ];
          const inaccessible=targets.flatMap(selector=>[...document.querySelectorAll(selector)]
            .filter(visible)
            .filter(element=>{
              const box=element.getBoundingClientRect();
              return box.left < -8 || box.right > window.innerWidth+8;
            })
            .map(element=>({selector,rect:Math.round(element.getBoundingClientRect().right)})));
          return {
            viewport, pageWidth,overflow:Math.max(0,pageWidth-viewport),
            lang:root.lang,dir:root.dir,
            hasMain:!!document.querySelector("main,.vl-flagship,.v10-workspace,.vc73-auth,.vel-shell,.vcom-root,.vc-money"),
            title:document.title.slice(0,100),inaccessible,
          };
        });
        if(!measure.hasMain)error="No application surface found";
        else if(measure.overflow>8)error="Page-wide horizontal overflow "+measure.overflow+"px";
        else if(measure.inaccessible.length)error="Header/dialog control outside viewport";
        else if(measure.lang!=="de")error="Selected German locale not applied: "+measure.lang;
        if([320,390,820,1440].includes(vp.width)&&
          ["/","/veto-charts","/account","/eye-lite","/community","/pricing","/billing","/academy"].includes(route.path)){
          await page.screenshot({path:join(imagesDir,route.name.replace(/\W+/g,"-").toLowerCase()+"-"+vp.width+".png"),
            fullPage:false,animations:"disabled",timeout:15000}).catch(()=>{});
        }
      }catch(caught){error=String(caught).slice(0,220);}
      findings.push({screen:vp.kind,width:vp.width,height:vp.height,route:route.path,
        ok:!error,error,...measure});
      console.log((error?"FAIL":"PASS")+" "+vp.width+" "+route.path+
        (error?" "+error:" overflow="+measure.overflow+"px"));
    }
  }
  for(const width of [320,390,820]){
    await page.setViewportSize({width,height:840});
    await page.goto(origin+"/?lang=ar",{waitUntil:"domcontentloaded"});
    await page.waitForTimeout(400);
    const direction=await page.evaluate(()=>({lang:document.documentElement.lang,
      dir:document.documentElement.dir}));
    const pass=direction.lang==="ar"&&direction.dir==="rtl";
    findings.push({screen:"Arabic RTL",width,route:"/?lang=ar",ok:pass,
      error:pass?null:"Incorrect Arabic direction",...direction});
    console.log((pass?"PASS":"FAIL")+" Arabic RTL "+width+" "+JSON.stringify(direction));
  }

  // Verify keyboard focus handling and real mobile-dialog bounds without writes.
  for(const width of [320,390,820]){
    await page.setViewportSize({width,height:740});
    await page.goto(origin+"/community?lang=de",{waitUntil:"domcontentloaded"});
    await page.waitForTimeout(650);
    let ok=false,reason=null;
    try{
      const opener=page.locator(".vcom-create-small").first();
      await opener.waitFor({state:"visible",timeout:8000});
      await opener.click();
      const modal=page.locator(".vcom-modal.vcom-studio");
      await modal.waitFor({state:"visible",timeout:5000});
      const geometry=await modal.evaluate(el=>{
        const rect=el.getBoundingClientRect();
        return {left:rect.left,right:rect.right,bottom:rect.bottom,
          width:el.clientWidth,scrollWidth:el.scrollWidth};
      });
      await page.keyboard.press("Escape");
      await modal.waitFor({state:"hidden",timeout:5000});
      const closed=true;
      ok=closed&&geometry.left>=-8&&geometry.right<=width+8&&
        geometry.scrollWidth<=geometry.width+8;
      if(!ok)reason="Studio modal exceeds viewport or Escape did not close";
    }catch(error){reason=String(error).slice(0,180);}
    findings.push({screen:"Community studio keyboard",width,route:"/community",ok,error:reason});
    console.log((ok?"PASS":"FAIL")+" Community studio "+width+(reason?" "+reason:""));
  }
  // Eye scanner is an opt-in view; opened only to inspect labels and geometry.
  for(const width of [320,390,820]){
    await page.setViewportSize({width,height:840});
    await page.goto(origin+"/eye-lite?lang=de",{waitUntil:"domcontentloaded"});
    await page.waitForTimeout(650);
    let ok=false,reason=null;
    try{
      const toggle=page.locator(".vel-market-browser-trigger>button").first();
      await toggle.waitFor({state:"visible",timeout:8000});
      const before=await page.locator("#vel-market-browser").isHidden();
      await toggle.click();
      const browserPanel=page.locator("#vel-market-browser");
      await browserPanel.waitFor({state:"visible",timeout:5000});
      const measure=await page.evaluate(()=>{
        const el=document.querySelector("#vel-market-browser");
        return {open:!!el&&!el.hasAttribute("hidden"),
          overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
          rows:[...document.querySelectorAll(".vel-market-select")].length,
          labeled:[...document.querySelectorAll(".vel-market-select>span[data-label]")].length};
      });
      ok=before&&measure.open&&measure.overflow<=8&&
        (!measure.rows||measure.labeled===measure.rows*3);
      if(!ok)reason="Market scanner hidden/label/overflow contract failed: "+JSON.stringify(measure);
    }catch(error){reason=String(error).slice(0,180);}
    findings.push({screen:"Eye scanner expanded",width,route:"/eye-lite",ok,error:reason});
    console.log((ok?"PASS":"FAIL")+" Eye scanner "+width+(reason?" "+reason:""));
  }
  // User-selected language remains in the URL and document; never touch login.
  await page.setViewportSize({width:320,height:740});
  await page.goto(origin+"/?lang=de",{waitUntil:"domcontentloaded"});
  await page.waitForTimeout(700);
  let switchOk=false,switchReason=null;
  try{
    const picker=page.locator(".vc-lang select").first();
    await picker.waitFor({state:"visible",timeout:8000});
    await picker.selectOption("ja");
    await page.waitForTimeout(400);
    const actual=await page.evaluate(()=>({lang:document.documentElement.lang,
      query:new URLSearchParams(window.location.search).get("lang")}));
    switchOk=actual.lang==="ja"&&actual.query==="ja";
    if(!switchOk)switchReason=JSON.stringify(actual);
  }catch(error){switchReason=String(error).slice(0,180);}
  findings.push({screen:"Native locale switch",width:320,route:"/?lang=de",ok:switchOk,error:switchReason});
  console.log((switchOk?"PASS":"FAIL")+" Native locale switch 320"+(switchReason?" "+switchReason:""));
  await context.close();
}finally{
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
  const payload={date:new Date().toISOString(),cases:findings.length,
    passed:findings.filter(x=>x.ok).length,failed:findings.filter(x=>!x.ok).length,
    jsErrors,findings};
  await writeFile(join(output,"responsive-qa-results.json"),JSON.stringify(payload,null,2));
  console.log("RESPONSIVE QA "+payload.passed+"/"+payload.cases+
    " JS page errors observed="+jsErrors.length);
}
assert.equal(findings.filter(x=>!x.ok).length,0,
  "Responsive QA found real viewport failures; inspect responsive-qa-results.json");
