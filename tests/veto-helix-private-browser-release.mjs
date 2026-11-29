#!/usr/bin/env node
/**
 * Read-only real Chromium QA of the restored original HELIX cockpit.
 * Run after npm run build:charts-server-v124 and
 * npx playwright install chromium --only-shell.
 *
 * No sign-in, checkout, exchange connections, paper trades or live orders.
 * Browser traffic permits only GET/HEAD requests. No synthetic prices or
 * user-specific records are passed to the real app.
 */
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdirSync} from "node:fs";
import {chromium} from "playwright";

mkdirSync("qa-artifact",{recursive:true});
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

  for(const width of [320,344,360,375,390,393,414,430,600,700,733,768,820,1024,1280,1440,1920]){
    await page.setViewportSize({width,height:width<=430?840:900});
    const response=await page.goto(url,{waitUntil:"domcontentloaded",timeout:25000});
    assert.ok(response?.ok(),"HELIX request failed at "+width+": "+response?.status());
    await page.locator('[data-veto-helix-workspace]').waitFor({state:"visible"});
    // V249: signed-out visitors are introduced to HELIX rather than shown
    // operational controls; if identity cannot be checked, the historic
    // recovery cockpit is preserved with its independent server order gates.
    await page.locator('[data-helix-guest-v249], [data-helix-live-terminal]').first().waitFor({state:"visible",timeout:16000});
    const guestVisible=await page.locator('[data-helix-guest-v249]').isVisible();
    if(guestVisible){
      assert.equal(await page.locator('.vh249-chapter').count(),6,
        "HELIX decision explainer stages are missing for visitor");
      assert.equal(await page.locator('[data-helix-live-terminal]').count(),0,
        "Anonymous visitor must not see the full live terminal");
      assert.equal(await page.locator('[data-helix-execution-evidence]').count(),0);
      assert.equal(await page.locator("[data-helix-guest-v3]").count(),1);
      if(width===390||width===1440){
        const guest=page.locator("[data-helix-guest-v3]");
        for(const [index,id] of ["observe","research","challenge","decide","control","remember"].entries()){
          await guest.locator(".vh249-chapter").nth(index).click();
          assert.equal(await guest.getAttribute("data-active-stage"),id);
          assert.equal(await guest.locator(".vh249-theatre [data-helix-visual-story]").getAttribute("data-helix-visual-story"),id);
          assert.equal(await guest.locator(".vh249-chapter[aria-pressed=true]").count(),1);
          if(id==="decide")assert.equal((await guest.locator("[data-helix-demo-result] strong").innerText()).trim(),"WAIT");
        }
        assert.equal(await guest.locator("[data-helix-guest-tools] article").count(),6);
        assert.equal(await guest.locator("[data-helix-guest-navigation] a").count(),5);
        for(const shortcut of await guest.locator("[data-helix-guest-navigation] a").all()){
          const target=await shortcut.getAttribute("href");
          assert.ok(target?.startsWith("#"));
          assert.equal(await guest.locator(target).count(),1,"Guest shortcut target missing");
        }
        const modulePreview=guest.locator(".vh3-module-example").first();
        await modulePreview.locator("summary").click();
        assert.ok(await modulePreview.locator("p").isVisible());
        await modulePreview.locator("summary").click();
        await guest.locator(".vh3-execution summary").click();
        assert.ok(await guest.locator('.vh3-execution [data-helix-visual-story="execute"]').isVisible());
        await guest.locator(".vh3-execution summary").click();
        await guest.locator(".vh249-chapter").nth(0).click();
        await page.screenshot({path:"qa-artifact/helix-guest-v3-"+width+".png",fullPage:true});
      }
      const dims=await page.evaluate(()=>({
        viewport:document.documentElement.clientWidth,
        scrollWidth:Math.max(document.documentElement.scrollWidth,document.body?.scrollWidth??0),
      }));
      assert.ok(dims.scrollWidth-dims.viewport<=8,
        "Guest page document overflow at "+width+"px: "+(dims.scrollWidth-dims.viewport));
      findings.push({width,overflow:dims.scrollWidth-dims.viewport,guestVisible:true});
      console.log("PASS HELIX V249 guest "+width+"px: stages and no private terminal");
      continue;
    }
    await page.getByRole("heading",{name:"HELIX Private",exact:true}).waitFor({state:"visible"});
    // Public market context remains accessible without exposing any user trading authority.
    await page.locator('[data-helix-live-terminal]').waitFor({state:"visible",timeout:16000});
    assert.equal(await page.locator('[data-helix-execution-evidence]').count(),0,
      "Private account execution evidence must not appear without an authenticated selected account");
    const nav=page.locator(width<=900?'nav.vh-master-mobile-nav':'nav.vi-side');
    await nav.waitFor({state:"visible"});
    const labels=await nav.innerText();
    assert.match(labels,/Overview|Readiness/);
    if(width<=900){
      for(const name of ["Strategy","Risk","Portfolio","More"]) assert.ok(labels.includes(name),name+" missing at "+width);
      await nav.locator("summary").click();
      const more=nav.locator(".vh-master-more-panel");
      await more.waitFor({state:"visible"});
      const moreLabels=await more.innerText();
      for(const name of ["Exchanges","Markets","Performance","Settings","Discover HELIX"]) assert.ok(moreLabels.includes(name),name+" not reachable");
      await nav.locator("summary").click();
    }else{
      assert.match(labels,/Exchanges/);
      assert.match(labels,/Risk Mandate/);
      assert.match(labels,/Positions/);
      assert.match(labels,/Markets/);
    }
    assert.equal(await page.locator("#vhp-explorer-title").count(),0,
      "The paid-only Research Explorer displaced the original cockpit at "+width);
    assert.equal(await page.locator('button[data-mode="preview"][aria-pressed="true"]').count(),1,
      "Live section is not initially selected at "+width);
    const widths=await page.evaluate(()=>({
      viewport:document.documentElement.clientWidth,
      scrollWidth:Math.max(document.documentElement.scrollWidth,document.body?.scrollWidth??0),
    }));
    const overflow=widths.scrollWidth-widths.viewport;
    assert.ok(overflow<=8,"Horizontal document overflow "+overflow+"px at "+width);
    findings.push({width,overflow,cockpitVisible:true});
    console.log("PASS HELIX restored cockpit "+width+"px: responsive navigation, Live selected, no paid gate, overflow "+overflow+"px");
  }

  // V246 approved Explore mockup: one research/data-scale section, not duplicated in Paper.
  for(const width of [320,360,390,430,600,820,1440]){
    await page.setViewportSize({width,height:width<=430?844:900});
    const research=await page.goto(url+"?view=explore&mode=live",{waitUntil:"domcontentloaded"});
    assert.ok(research?.ok(),"HELIX Discover route failed at "+width);
    await page.locator("[data-helix-research-scale]").waitFor({state:"visible"});
    const scale=page.locator(".vhe-scale-number");
    assert.equal((await scale.innerText()).trim(),"674,802,060","Historical research archive changed");
    assert.equal(await scale.count(),1,"Research archive counter appears more than once");
    const steps=page.locator(".vhe-protocol-steps button");
    assert.equal(await steps.count(),5,"Approved five-stage decision process absent");
    assert.equal(await page.locator(".vh246-mesh").count(),1,"Original research mesh illustration missing");
    const viewport=await page.evaluate(()=>document.documentElement.clientWidth);
    const widthOfDocument=await page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body?.scrollWidth??0));
    assert.ok(widthOfDocument-viewport<=8,"Discover document overflow at "+width+"px: "+(widthOfDocument-viewport));
    if(width===390)await page.screenshot({path:"qa-artifact/helix-v248-discover-390.png",fullPage:true});
    console.log("PASS HELIX V246 Discover "+width+"px: research isolated, five interactive stages, mesh and no overflow");
  }
  await page.setViewportSize({width:390,height:844});
  await page.locator(".vhe-protocol-steps button").last().click();
  assert.equal(await page.locator('.vhe-protocol-steps button[aria-pressed="true"]').count(),1,
    "Decision-stage selection not interactive");

  for(const width of [320,390,820]){
    await page.setViewportSize({width,height:900});
    const paper=await page.goto(url+"?view=intelligence&mode=paper",{waitUntil:"domcontentloaded"});
    assert.ok(paper?.ok(),"HELIX Paper route failed at "+width);
    await page.locator("[data-helix-command-center]").waitFor({state:"visible"});
    assert.equal(await page.locator("[data-helix-research-scale]").count(),0,
      "Duplicated historical research appeared in Paper at "+width);
    assert.equal(await page.locator("[data-helix-research-evidence]").count(),0,
      "Research dossier must live only in Discover");
    assert.equal(await page.locator(".vh246-paper-hero-art .vh246-mesh").count(),1,
      "Paper geometric visual missing");
    assert.equal(await page.locator('button[data-mode="preview"][aria-pressed="true"]').count(),0,
      "Paper page unexpectedly switched to Live");
    const widths=await page.evaluate(()=>({
      viewport:document.documentElement.clientWidth,
      scrollWidth:Math.max(document.documentElement.scrollWidth,document.body?.scrollWidth??0),
    }));
    assert.ok(widths.scrollWidth-widths.viewport<=8,
      "Paper document overflow at "+width+"px: "+(widths.scrollWidth-widths.viewport));
    console.log("PASS HELIX V246 Paper "+width+"px: no research duplication, genuine Paper ledger, mesh and no overflow");
  }
  // Guest appearance/language coverage uses local display preferences only.
  if(findings.some(item=>item.guestVisible)){
    for(const language of ["en","ru"]){
      for(const appearance of ["dark","light"]){
        await page.evaluate(({language,appearance})=>{
          localStorage.setItem("veto-locale",language);
          localStorage.setItem("veto-intelligence-appearance",appearance);
        },{language,appearance});
        for(const [width,height] of [[320,740],[390,844],[820,1180],[844,390],[1440,900]]){
          await page.setViewportSize({width,height});
          await page.goto(url,{waitUntil:"domcontentloaded"});
          const guest=page.locator("[data-helix-guest-v3]");
          await guest.waitFor({state:"visible"});
          await page.waitForFunction(({appearance,language})=>document.documentElement.dataset.vetoAppearance===appearance&&document.documentElement.lang.toLowerCase().startsWith(language),{appearance,language});
          const metrics=await guest.evaluate(el=>{
            const card=el.querySelector(".vh3-modules article");
            const nav=el.querySelector(".vh3-section-nav a");
            return {overflow:Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth,
              background:card?getComputedStyle(card).backgroundColor:"",
              navHeight:nav?.getBoundingClientRect().height??0};
          });
          assert.ok(metrics.overflow<=8,"Guest overflow "+language+" "+appearance+" "+width);
          assert.ok(metrics.navHeight>=43,"Guest navigation touch target too small");
          if(appearance==="light")assert.match(metrics.background,/rgb\(255, 255, 255\)/,"Guest module did not switch to light");
          assert.equal(await guest.locator('[data-helix-live-terminal]').count(),0);
          await page.screenshot({path:"qa-artifact/helix-guest-v3-"+language+"-"+appearance+"-"+width+"x"+height+".png",fullPage:true});
        }
      }
    }
    await page.evaluate(()=>{localStorage.setItem("veto-locale","en");localStorage.setItem("veto-intelligence-appearance","dark");});
  }
  await page.setViewportSize({width:390,height:844});
  // Independent mobile routes, no private account or synthetic data needed.
  await page.goto(url+"?view=intelligence&mode=paper",{waitUntil:"domcontentloaded"});
  const mobile=page.locator("nav.vh-master-mobile-nav");
  await mobile.waitFor({state:"visible"});
  assert.equal(await mobile.getByRole("link",{name:"Strategy",exact:true}).getAttribute("aria-current"),"page");
  await mobile.locator("summary").click();
  await mobile.locator(".vh-master-more-panel").getByRole("link",{name:"Performance",exact:true}).focus();
  await page.keyboard.press("Escape");
  assert.equal(await mobile.locator("details").getAttribute("open"),null,"More must close on Escape");
  await mobile.locator("summary").click();
  await mobile.locator(".vh-master-more-panel").getByRole("link",{name:"Performance",exact:true}).click();
  await page.waitForURL(/view=performance/);
  assert.equal(new URL(page.url()).searchParams.get("mode"),"paper","More navigation lost Paper mode");
  await page.locator('[data-helix-command-center]').waitFor({state:"visible"});
  await page.locator('button[data-mode="preview"]').click();
  await page.locator('[data-helix-live-analysis="performance"]').waitFor({state:"visible"});
  assert.equal(await page.locator('[data-helix-live-terminal]').count(),0,"Live performance aliased to Overview");
  await mobile.getByRole("link",{name:"Strategy",exact:true}).click();
  await page.locator('[data-helix-live-analysis="intelligence"]').waitFor({state:"visible"});
  assert.match(await page.locator('[data-helix-live-analysis]').innerText(),/UNVERIFIED DATA/);
  const registry=page.locator("[data-helix-strategy-releases]");
  await registry.waitFor({state:"visible"});
  assert.equal(await registry.locator(".vh-master-release-rows article").count(),0,
    "Anonymous visitor must not see owner release records");
  assert.equal(await registry.locator("select").count(),0,"Anonymous visitor must not see account selector");

  await page.screenshot({path:"qa-artifact/helix-master-live-strategy-390.png",fullPage:true});
  console.log("PASS HELIX master mobile routes: Paper retained, Live analysis distinct and unverified");
  await page.goto(url+"?view=positions&mode=live",{waitUntil:"domcontentloaded"});
  const portfolio=page.locator("[data-helix-portfolio]");
  await portfolio.waitFor({state:"visible"});
  assert.equal(await portfolio.locator(".vh-master-portfolio-metrics strong").count(),4);
  for(const metric of await portfolio.locator(".vh-master-portfolio-metrics strong").allTextContents())
    assert.equal(metric.trim(),"—","Unknown aggregate must not be displayed as zero");
  assert.equal(await portfolio.locator('[data-helix-execution-evidence]').count(),0,
    "Anonymous visitor must not see account position evidence");
  assert.match(await page.locator("nav.vh-master-mobile-nav").getByRole("link",{name:"Portfolio",exact:true}).getAttribute("aria-current"),/page/);
  await page.screenshot({path:"qa-artifact/helix-master-portfolio-390.png",fullPage:true});
  console.log("PASS HELIX master anonymous portfolio: aggregates unavailable, no account evidence");
  const risk=await page.goto(url+"?view=risk&mode=paper",{waitUntil:"domcontentloaded"});
  assert.ok(risk?.ok(),"HELIX Paper risk route unavailable");
  await page.locator(".vhr-root").waitFor({state:"visible",timeout:15000});
  const selected=page.locator(".vhr-preset.is-selected");
  assert.equal(await selected.count(),1,"Selected Paper risk profile not rendered");
  const accent=await page.locator(".vhr-slider input").first().evaluate(el=>getComputedStyle(el).accentColor);
  assert.ok(/104, 26, 43|#681a2b/i.test(accent),"Risk slider does not use VETO Burgundy: "+accent);
  console.log("PASS HELIX V246 Paper Risk: selected profile and Burgundy slider");
  // Local preference only; no account mutation, no simulated financial data.
  for(const language of ["en","ru"]){
    for(const appearance of ["dark","light"]){
      await page.evaluate(({language,appearance})=>{
        localStorage.setItem("veto-locale",language);
        localStorage.setItem("veto-intelligence-appearance",appearance);
      },{language,appearance});
      for(const [width,height] of [[320,740],[393,852],[820,1180],[844,390],[1440,900]]){
        await page.setViewportSize({width,height});
        await page.goto(url+"?view=risk&mode=paper",{waitUntil:"domcontentloaded"});
        await page.locator(".vhr-root").waitFor({state:"visible"});
        await page.waitForFunction(({appearance,language})=>
          document.documentElement.dataset.vetoAppearance===appearance&&
          document.documentElement.lang.toLowerCase().startsWith(language),{appearance,language});
        const layout=await page.evaluate(()=>{
          const root=document.querySelector(".vhr-root");
          const input=root?.querySelector(".vhr-inputs input");
          return {overflow:Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth,
            rootBg:root?getComputedStyle(root).backgroundColor:"",
            inputHeight:input?.getBoundingClientRect().height??0};
        });
        assert.ok(layout.overflow<=8,"Risk overflow "+language+" "+appearance+" "+width+"px");
        assert.ok(layout.inputHeight>=40,"Risk input touch target too small");
        if(appearance==="light")assert.match(layout.rootBg,/rgb\(255, 255, 255\)/,"Paper risk surface did not switch to light");
        await page.screenshot({path:"qa-artifact/helix-master-risk-"+language+"-"+appearance+"-"+width+"x"+height+".png",fullPage:true});
        console.log("PASS HELIX risk matrix "+language+" "+appearance+" "+width+"x"+height);
      }
    }
  }
  await page.evaluate(()=>{localStorage.setItem("veto-locale","en");localStorage.setItem("veto-intelligence-appearance","dark");});
  await page.setViewportSize({width:390,height:844});

  const market=await page.goto(url+"?view=markets&mode=live",{waitUntil:"domcontentloaded"});
  assert.ok(market?.ok(),"Restored markets route failed");
  const instruments=page.locator('[data-helix-market-universe]');
  await instruments.waitFor({state:"visible"});
  // Wait until client hydration has settled before changing controlled selects.
  await page.waitForTimeout(600);
  await instruments.getByLabel("Venue").selectOption("okx");
  await instruments.getByLabel("Market type").selectOption("coin_m");
  await page.waitForTimeout(350);
  const venueValue=await instruments.getByLabel("Venue").inputValue();
  const segmentValue=await instruments.getByLabel("Market type").inputValue();
  await instruments.locator(".vhp-universe-coverage summary").click();
  const coverage=await instruments.locator(".vh248-market-coverage-details > strong").innerText();
  assert.equal(venueValue,"okx","Venue control did not retain OKX selection");
  assert.equal(segmentValue,"coin_m","Market type control did not retain COIN-M selection");
  assert.match(coverage,/Research catalogue|Каталог для изучения/, "Exchange capability disclosure mismatch: "+coverage);
  const matrix=instruments.locator(".vhp-market-matrix");
  await matrix.locator("summary").click();
  assert.equal(await matrix.locator("button").count(),9,"Restored cockpit lost the 3×3 market matrix");
  await instruments.getByRole("textbox",{name:"Find instruments"}).fill("BTC");
  await instruments.getByRole("button",{name:"Search",exact:true}).click();
  // V248: test the real user-visible failure recovery, not a mocked successful market feed.
  await page.route("**/api/helix-market-universe?*",route=>{
    const url=new URL(route.request().url());
    if(url.searchParams.get("venue")==="binance")return route.fulfill({
      status:503,contentType:"application/json",
      body:JSON.stringify({ok:false,code:"MARKET_UNIVERSE_UNAVAILABLE"}),
    });
    return route.continue();
  });
  await instruments.getByLabel("Venue").selectOption("binance");
  await page.locator(".vh248-market-recovery").waitFor({state:"visible",timeout:15000});
  await page.screenshot({path:"qa-artifact/helix-v248-market-recovery-390.png",fullPage:false});
  assert.equal(await page.locator(".vh248-market-recovery-actions button").count(),3,
    "Failure must show retry and two explicitly labelled other venues");
  await page.locator(".vh248-market-recovery-actions button").filter({hasText:"Bybit"}).click();
  assert.equal(await instruments.getByLabel("Venue").inputValue(),"bybit",
    "Explicit recovery switched to a different venue without changing user-selected identity");
  await page.unroute("**/api/helix-market-universe?*");
  // Real read-only integration check through the deployed HELIX server path:
  // the official Binance Spot gateway must actually return matching symbols,
  // not a Bybit/OKX alias or fabricated default market list.
  const binanceProbe=await page.request.get(
    "http://127.0.0.1:"+port+
      "/api/helix-market-universe?venue=binance&segment=spot&q=BTC&offset=0&limit=60",
    {timeout:25000},
  );
  assert.equal(binanceProbe.status(),200,
    "HELIX Binance Spot server catalogue remains unavailable: "+binanceProbe.status());
  const binancePayload=await binanceProbe.json();
  assert.equal(binancePayload.ok,true);
  assert.equal(binancePayload.venue,"binance");
  assert.equal(binancePayload.segment,"spot");
  assert.equal(binancePayload.liveExecutionAuthorized,false);
  assert.ok(Array.isArray(binancePayload.items)&&
    binancePayload.items.some(item=>item.symbol==="BTCUSDT"&&item.venue==="binance"),
    "Binance Spot BTCUSDT missing from real official public catalogue");
  console.log("PASS HELIX V248 Binance Spot live source: BTCUSDT, same-venue identity and no order authority");
  await page.goto(url+"?view=markets&mode=live",{waitUntil:"domcontentloaded"});
  await page.locator(".vhp-universe-meta").waitFor({state:"visible",timeout:24000});
  await page.screenshot({path:"qa-artifact/helix-v248-markets-binance-390.png",fullPage:true});
  console.log("PASS HELIX V248 market errors: retry/explicit venue selection, no false Binance results");

  console.log("PASS restored HELIX: historical research disclosure + nine-market discovery retained");

  assert.deepEqual(errors,[],"Unexpected browser page errors");
  console.log("PASS HELIX original cockpit browser QA "+findings.length+" viewports. No state-changing requests executed.");

}finally{
  if(browser)await browser.close().catch(()=>{});
  if(runtime.exitCode===null){runtime.kill("SIGTERM");}
}
