/**
 * VETO EYE browser acceptance — isolated QA only.
 * Starts the built local Nitro server. No login, private keys, order actions,
 * financial operations, account mutations or production endpoints.
 * Run after "npx vite build && npx playwright install chromium --only-shell".
 */
import assert from "node:assert/strict";
import {spawn,execFile} from "node:child_process";
import {promisify} from "node:util";
import {mkdir,readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

const root=fileURLToPath(new URL("../",import.meta.url));
const PORT="44981",base="http://127.0.0.1:"+PORT;
const server=spawn(process.execPath,[".output/server/index.mjs"],{
  cwd:root,env:{...process.env,PORT,HOST:"127.0.0.1",NODE_ENV:"production"},
  stdio:["ignore","pipe","pipe"]
});
const lines=[];
server.stdout.on("data",b=>lines.push(String(b).slice(0,1000)));
server.stderr.on("data",b=>lines.push(String(b).slice(0,1000)));
let browser;
try{
  let ready=false;
  for(let i=0;i<100;i++){
    if(server.exitCode!==null)break;
    try{
      const response=await fetch(base+"/eye-lite",{signal:AbortSignal.timeout(1100)});
      if(response.ok){ready=true;break;}
    }catch{}
    await new Promise(resolve=>setTimeout(resolve,150));
  }
  assert.ok(ready,"Built local SSR did not start: "+lines.slice(-8).join(" "));
  const probe=await promisify(execFile)(process.execPath,["--experimental-strip-types","scripts/veto-eye-live-source-probe.mjs",base],{cwd:root,timeout:60000,maxBuffer:100000});
  console.log(probe.stdout.trim());
  // Two official NASA SVS historical textures must actually arrive as
  // same-origin validated PNG; offline fallback is not a passing image QA.
  for(const name of ["blue-marble.png","city-lights.png"]){
    const materialized=await readFile(root+".output/public/earth/"+name);
    assert.ok(materialized.length>100000,
      "Vite did not bundle verified NASA texture "+name);
    const texture=await fetch(base+"/earth/"+name,{
      signal:AbortSignal.timeout(16000)
    });
    assert.equal(texture.status,200,"NASA "+name+" same-origin source unavailable");
    assert.match(texture.headers.get("content-type")??"",/^image\/png/);
    const image=new Uint8Array(await texture.arrayBuffer());
    assert.ok(image.length>100000,
      "NASA "+name+" was not served as an image");
    const dimensions=new DataView(image.buffer,image.byteOffset,image.byteLength);
    assert.equal(dimensions.getUint32(16,false),2048);
    assert.equal(dimensions.getUint32(20,false),1024);
  }
  browser=await chromium.launch({headless:true,
    args:["--no-sandbox","--disable-dev-shm-usage","--no-zygote"]});
  await mkdir(root+"dist/eye-browser-evidence/",{recursive:true});

  const summary=[];
  for(const width of [320,344,360,375,390,430,600,700,820,1024,1440]){
    const context=await browser.newContext({
      viewport:{width,height:900},isMobile:width<=430,hasTouch:width<=430,
      reducedMotion:"reduce",deviceScaleFactor:1
    });
    await context.addInitScript(()=>{
      localStorage.setItem("veto-locale","en");
    });
    const page=await context.newPage();
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message.slice(0,200)));
    const res=await page.goto(base+"/eye-lite",{
      waitUntil:"domcontentloaded",timeout:20000
    });
    assert.equal(res?.ok(),true,"EYE Lite SSR must respond 200 at "+width);
    const go=async(id)=>{await page.locator(`a[href="#${id}"]:visible`).first().click();};
    await go("eye-pulse");
    await page.waitForFunction(()=>document.querySelector(".vel-shell")?.getAttribute("data-eye-active-workspace")==="analysis");
    assert.equal(await page.locator(".vel-workspace-nav a[aria-current=page]").count(),1);
    assert.ok(await page.locator("#eye-world-brief").isHidden());
    if(width<=820){
      const nav=await page.locator(".vel-workspace-nav").evaluate(el=>({position:getComputedStyle(el).position,bottom:el.getBoundingClientRect().bottom,viewport:innerHeight}));
      assert.equal(nav.position,"fixed");assert.ok(nav.bottom<=nav.viewport+1);
    }
    const button=page.locator(".vel-macro-toggle");
    await button.waitFor({state:"visible",timeout:20000});
    await page.waitForLoadState("load",{timeout:20000});
    // SSR buttons may paint before React hydration attaches handlers.
    // Ensure the test exercises the hydrated interactive control.
    let opened=false;
    for(let attempt=0;attempt<6;attempt++){
      if(await button.getAttribute("aria-expanded")==="true"){
        opened=true;break;
      }
      await button.click({timeout:12000});
      try{
        await page.waitForFunction(()=>{
          return document.querySelector(".vel-macro-toggle")
            ?.getAttribute("aria-expanded")==="true";
        },null,{timeout:1800});
        opened=true;break;
      }catch{
        await page.waitForTimeout(350);
      }
    }
    assert.ok(opened,"Macro Desk button did not hydrate/respond at "+width+
      ": "+JSON.stringify(errors));
    const panel=page.locator(".vel-macro-body");
    await panel.waitFor({state:"visible",timeout:12000});
    await page.waitForFunction(()=>{
      const root=document.querySelector(".vel-macro-root");
      return Boolean(root)&&!root.querySelector(".vel-macro-state")?.textContent?.includes("Checking official");
    },{},{timeout:16000});
    const read=await page.evaluate(()=>{
      const panel=document.querySelector(".vel-macro-root");
      const body=document.documentElement;
      const sourcebar=panel?.querySelector(".vel-macro-sourcebar");
      const consensus=panel?.querySelector(".vel-macro-consensus");
      return {
        panelWidth:panel?.clientWidth??0,
        panelScrollWidth:panel?.scrollWidth??0,
        pageWidth:body.clientWidth,
        pageScrollWidth:body.scrollWidth,
        hasSource:Boolean(sourcebar),
        hasConsensus:Boolean(consensus),
        metricCards:panel?.querySelectorAll(".vel-macro-metric").length??0,
        unavailable:panel?.textContent?.includes("Calendar unavailable")??false,
        hasUnverifiedText:panel?.textContent?.includes("NOT VERIFIED")??false,
        hasError:panel?.textContent?.includes("Unable to verify")??false,
        officialLinks:[...(panel?.querySelectorAll("a[href]")??[])]
          .map(a=>a.getAttribute("href"))
          .filter(Boolean).slice(0,12)
      };
    });
    assert.ok(read.panelWidth>0,"Macro Desk panel must mount");
    assert.ok(read.panelScrollWidth<=read.panelWidth+5,
      "Macro Desk horizontal overflow at "+width+"px: "+JSON.stringify(read));
    assert.ok(read.hasSource&&read.hasConsensus&&read.hasUnverifiedText,
      "Macro Desk must visibly distinguish official source from absent consensus");
    assert.ok(read.metricCards>=2,
      "Official statistics unavailable on browser at "+width+"px: "+JSON.stringify(read));
    assert.ok(read.officialLinks.every(url=>{
      try{return new URL(url,base).protocol==="https:";}catch{return false;}
    }),"Official macro source links must use HTTPS");
    assert.equal(errors.length,0,
      "Unhandled browser JavaScript error at "+width+": "+errors.join("; "));
    // Global multi-market researcher must mount before venue-specific tape and
    // be fully responsive, with real press state (not seven decorative cards).
    const network=page.locator("#eye-intelligence-network");
    await go("eye-world-brief");
    const briefing=page.locator("#eye-world-brief");
    const research=page.locator("#eye-research-tools");
    assert.equal(await briefing.locator(":scope > .vel-world-brief-metrics article").count(),4);
    assert.equal(await briefing.locator(".vel-observatory-integrity article").count(),4);
    assert.ok(await briefing.locator(".vel-observatory-research").isVisible());
    assert.match(await briefing.locator(".vel-observatory-integrity article").nth(3).innerText(),/Not assessed/);
    const briefingSize=await briefing.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth}));
    assert.ok(briefingSize.scroll-briefingSize.width<=5,"Observatory briefing overflows at "+width+"px");

    await go("eye-pulse");
    await go("eye-research-tools");
    assert.equal(await research.locator(".vel-world-energy-metrics article").count(),3);
    assert.equal(await research.locator("#eye-world-economy select").count(),3);
    assert.equal(await research.locator("#eye-world-economy select").nth(0).locator("option").count(),10);
    assert.equal(await research.locator("#eye-world-economy select").nth(2).locator("option").count(),4);
    assert.equal(await research.locator("#eye-daily-relationships select").count(),3);
    if(width===390||width===1440){
      const economy=research.locator("#eye-world-economy");
      await economy.locator("select").nth(1).selectOption("USA");
      assert.equal(await economy.locator("button[type=submit]").isDisabled(),true,"Same economy comparison must be blocked");
      await economy.locator("select").nth(1).selectOption("CHN");
      await economy.locator("select").nth(2).selectOption("FP.CPI.TOTL.ZG");
      await economy.locator("button[type=submit]").click();
      await economy.locator(".vel-eye-economy-table").waitFor({state:"attached",timeout:30000});
      assert.ok(await economy.locator("svg[role=img]").isVisible(),"World economy chart must render after source-backed comparison");
      const relation=research.locator("#eye-daily-relationships");
      await relation.locator("select").nth(1).selectOption("WTI");
      assert.equal(await relation.locator("button[type=submit]").isDisabled(),true,"Same instrument comparison must be blocked");
      await relation.locator("select").nth(1).selectOption("BRENT");
      await relation.locator("button[type=submit]").click();
      await relation.locator(".vel-daily-result").waitFor({state:"visible",timeout:25000});
      assert.ok(await relation.locator(".vel-daily-chart svg").first().isVisible(),"Matched observation chart must render");
      assert.ok(await relation.locator(".vel-daily-diagnostics").isVisible(),"Cross-asset diagnostics must be visible");
      assert.ok(await relation.locator(".vel-daily-diagnostics svg").isVisible(),"Rolling correlation chart must render");
      await research.screenshot({path:root+"dist/eye-browser-evidence/research-"+width+".png",animations:"disabled"});
    }
    assert.ok(await briefing.isHidden(),"Overview must not remain visible in Analysis");
    const researchSize=await research.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth}));
    assert.ok(researchSize.scroll<=researchSize.width+5,"Research tools overflow at "+width);
    await go("eye-world-brief");
    const briefSize=await briefing.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth}));
    assert.ok(briefSize.scroll<=briefSize.width+5,"World brief overflow at "+width);
    await go("eye-intelligence-network");
    await network.waitFor({state:"visible",timeout:12000});
    assert.ok(await briefing.isHidden(),"Overview must not remain visible in Markets");
    const lanes=network.locator(".vel-global-lane");
    assert.equal(await lanes.count(),7,"EYE must offer seven market research lenses");
    assert.equal(await lanes.nth(0).getAttribute("aria-pressed"),"true",
      "EYE defaults to macro and world context, never Bitcoin");
    const networkSize=await network.evaluate(el=>({
      width:el.clientWidth,scrollWidth:el.scrollWidth,
      workstreams:el.querySelectorAll(".vel-global-steps li").length,
      noExecution:el.textContent?.includes("RESEARCH ONLY")??false
    }));
    assert.ok(networkSize.width>0&&networkSize.scrollWidth<=networkSize.width+5,
      "EYE global research panel overflows at "+width+": "+JSON.stringify(networkSize));
    assert.equal(networkSize.workstreams,5,"Evidence-to-WAIT agent roles must be visible");
    assert.ok(networkSize.noExecution,"Research roles must disclose non-executing status");
    assert.equal(await network.locator(".vel-global-disclosure").getAttribute("open"),null);
    assert.equal(await network.locator(".vel-global-passport button").isVisible(),false);
    if(width===390||width===1440){
      await lanes.nth(1).click();
      await page.waitForFunction(()=>document.querySelectorAll(".vel-global-lane")[1]
        ?.getAttribute("aria-pressed")==="true",null,{timeout:5000});
      assert.ok(await network.locator(".vel-global-evidence-panel h3")
        .textContent().then(t=>/Stocks|Акции/.test(t??"")));
      // Evidence exports must actually copy a provenance-preserving ledger,
      // without invented global-equity quotes or autonomous agent results.
      await context.grantPermissions(["clipboard-read","clipboard-write"],{origin:base});
      await network.locator(".vel-global-disclosure > summary").click();
      await network.locator(".vel-global-passport button").click();
      await page.waitForFunction(()=>
        document.querySelector(".vel-global-copy-status")?.textContent?.includes("Copied"),
        null,{timeout:5000});
      const exported=JSON.parse(await page.evaluate(()=>navigator.clipboard.readText()));
      assert.equal(exported.product,"VETO EYE");
      assert.equal(exported.lens,"EQUITIES");
      assert.equal(exported.quote,null);
      assert.equal(exported.classification,"HEURISTIC_TOPIC_ROUTING_NOT_FACT_CHECKED");
      assert.equal(exported.workflow.at(-1).state,"WAIT");
      assert.ok(exported.constraints.includes("NOT_AN_ORDER_OR_TRADE_SIGNAL"));
      await network.locator(".vel-global-disclosure > summary").click();
      await lanes.nth(6).click();
      await page.waitForFunction(()=>document.querySelectorAll(".vel-global-lane")[6]
        ?.getAttribute("aria-pressed")==="true",null,{timeout:5000});
      await lanes.nth(0).click();
      await page.waitForFunction(()=>document.querySelectorAll(".vel-global-lane")[0]
        ?.getAttribute("aria-pressed")==="true",null,{timeout:5000});
      await network.screenshot({
        path:root+"dist/eye-browser-evidence/global-research-"+width+".png",
        animations:"disabled"
      });
    }
    await go("eye-pulse");
    if(width===390){
      await button.focus();
      await page.keyboard.press("Enter");
      await page.waitForFunction(()=>document.querySelector(".vel-macro-toggle")
        ?.getAttribute("aria-expanded")==="false",null,{timeout:3000});
      await page.keyboard.press("Enter");
      await page.waitForFunction(()=>document.querySelector(".vel-macro-toggle")
        ?.getAttribute("aria-expanded")==="true",null,{timeout:3000});
    }
    if(width===390||width===1440)
      await page.screenshot({path:root+"dist/eye-browser-evidence/macro-"+width+".png",
        animations:"disabled",fullPage:false});
    if(width===390||width===1440){
      await go("eye-global");
      const warning=page.locator(".veto-eye-warning");
      if(!await warning.isVisible()){
        const loadMap=page.locator("#eye-global .vel-world-placeholder button");
        if(await loadMap.isVisible())await loadMap.click();
      }
      await warning.waitFor({state:"visible",timeout:25000});
      const refresh=warning.getByRole("button",{name:"Check retained data",exact:true});
      let evidence=null;
      for(let attempt=0;attempt<6;attempt++){
        await refresh.click();
        await page.waitForFunction(()=>["READY","ERROR"].includes(document.querySelector(".veto-eye-warning")?.getAttribute("data-read-state")),null,{timeout:15000});
        evidence=await warning.evaluate(el=>({state:el.getAttribute("data-read-state"),
          world:el.getAttribute("data-world-state"),worldAt:Number(el.getAttribute("data-world-captured-at")),
          narrative:el.getAttribute("data-narrative-state"),narrativeAt:Number(el.getAttribute("data-narrative-captured-at")),
          divergence:el.getAttribute("data-divergence-state"),width:el.clientWidth,scroll:el.scrollWidth}));
        if(evidence.state==="READY"&&evidence.worldAt>0&&evidence.narrativeAt>0)break;
        await page.waitForTimeout(2000);
      }
      assert.ok(evidence?.state==="READY"&&evidence.worldAt>0&&evidence.narrativeAt>0,"Missing retained-source capture: "+JSON.stringify(evidence));
      assert.ok(["OBSERVED","NO_COMPARABLE_SOURCE"].includes(evidence.world));
      assert.ok(["OBSERVED","NO_BASELINE","NO_COMPARABLE_SOURCE"].includes(evidence.narrative));
      assert.ok(["OBSERVED","NO_COMPARABLE_PAIR"].includes(evidence.divergence));
      assert.ok(evidence.scroll<=evidence.width+5,"Warning center overflow at "+width);
      assert.equal(await page.locator("#veto-eye-impact-research").count(),1);
      console.log("VETO_EYE_RETAINED_SOURCE_ACCEPTANCE",JSON.stringify({width,...evidence}));
    }
    // News controls and light/dark CSS acceptance on representative narrow,
    // unfolded and desktop widths. Direct appearance attribute exercises the
    // CSS contract, not the account-wide theme preference switch.
    if([320,390,820,1440].includes(width)){
      await go("eye-lite-context");
      await page.waitForFunction(()=>document.querySelector(".vel-shell")?.getAttribute("data-eye-active-workspace")==="news");
      const news=page.locator("#eye-lite-context");
      const order=news.locator(".vel-news-order button");
      assert.equal(await order.count(),2);
      await order.nth(1).click();
      assert.equal(await order.nth(1).getAttribute("aria-pressed"),"true");
      await order.nth(0).click();
      assert.equal(await order.nth(0).getAttribute("aria-pressed"),"true");
      const disclosure=news.locator(".vel-news-context-disclosure");
      assert.equal(await disclosure.getAttribute("open"),null);
      await disclosure.locator("summary").click();
      assert.notEqual(await disclosure.getAttribute("open"),null);
      await disclosure.locator("summary").click();
      const original=await page.evaluate(()=>document.documentElement.getAttribute("data-veto-appearance"));
      for(const appearance of ["dark","light"]){
        await page.evaluate(value=>document.documentElement.setAttribute("data-veto-appearance",value),appearance);
        const colors=await news.evaluate(el=>{
          const panel=el.querySelector(".vel-feed-panel"),heading=el.querySelector(".vel-feed-header h3");
          const nav=document.querySelector(".vel-workspace-nav");
          return {background:getComputedStyle(panel).backgroundColor,heading:getComputedStyle(heading).color,
            focus:getComputedStyle(nav.querySelector("a[aria-current=page]")).boxShadow,
            overflow:el.scrollWidth-el.clientWidth};
        });
        assert.ok(colors.overflow<=5,"News overflow at "+width+" "+appearance);
        if(appearance==="light"){
          assert.equal(colors.background,"rgb(255, 255, 255)");
          assert.equal(colors.heading,"rgb(32, 32, 36)");
        }
        assert.notEqual(colors.focus,"none");
        await page.screenshot({path:root+"dist/eye-browser-evidence/news-"+width+"-"+appearance+".png",animations:"disabled"});
      }
      await page.evaluate(value=>{if(value===null)document.documentElement.removeAttribute("data-veto-appearance");else document.documentElement.setAttribute("data-veto-appearance",value);},original);
      if(width<=820){
        const safe=await page.evaluate(()=>{
          const nav=document.querySelector(".vel-workspace-nav"),footer=document.querySelector(".vel-footer");
          return {padding:parseFloat(getComputedStyle(footer).paddingBottom),navHeight:nav.getBoundingClientRect().height,bottom:innerHeight-nav.getBoundingClientRect().bottom};
        });
        assert.ok(safe.padding>=safe.navHeight+safe.bottom,"Footer clearance insufficient at "+width);
      }
    }
    const pageOverflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
    assert.ok(pageOverflow<=5,"Whole EYE page overflows at "+width+"px: "+pageOverflow);
    assert.equal(errors.length,0,"Unhandled browser error after interactions at "+width+": "+errors.join("; "));
    summary.push({width,globalOverflow:networkSize.scrollWidth-networkSize.width,
      globalLenses:await lanes.count(),macroOverflow:read.panelScrollWidth-read.panelWidth,
      pageOverflow,
      metrics:read.metricCards,calendarUnavailable:read.unavailable,
      javascriptErrors:errors.length});
    await context.close();
  }
  console.log("VETO_EYE_BROWSER_ACCEPTANCE",JSON.stringify(summary));
  assert.ok(summary.every(x=>x.macroOverflow<=5&&x.globalOverflow<=5&&x.pageOverflow<=5));
}finally{
  if(browser)await browser.close();
  server.kill("SIGTERM");
}
