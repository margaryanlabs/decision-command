import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

/**
 * V109 release-candidate Chromium gate.
 *
 * Unlike the historical V11 regression, / is the actual public landing and
 * /veto-charts is the real terminal. Closed candles come from a captured
 * Hyperliquid response (never simulated prices), with a pinned capture clock.
 * This is a deterministic UI smoke gate, not external SMTP / Android-device /
 * RLS / billing certification. Those must be verified separately.
 */
const root=fileURLToPath(new URL("../",import.meta.url));
const address="http://127.0.0.1:4459";
const captured=JSON.parse(readFileSync(root+"tests/fixtures/charts-hyperliquid-request.json","utf8")).req.endTime;
const raw=readFileSync(root+"tests/fixtures/charts-hyperliquid-btc-4h.json","utf8");
const fixture=JSON.parse(raw);
const server=spawn(process.execPath,[
  root+"node_modules/vite/bin/vite.js","preview","--config","review/charts/vite.config.ts",
  "--host","127.0.0.1","--port","4459","--strictPort",
],{cwd:root,stdio:["ignore","pipe","pipe"]});
const serverErrors=[];
server.stderr.on("data",data=>serverErrors.push(String(data)));
let browser;
const evidence=[];
try{
  let ready=false;
  for(let attempt=0;attempt<120;attempt++){
    try{ready=(await fetch(address+"/")).ok;}catch{/* still booting */}
    if(ready)break;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.ok(ready,"V109 preview unavailable: "+serverErrors.join(""));
  browser=await chromium.launch({
    executablePath:process.env.VETO_CHROMIUM_EXECUTABLE||undefined,
    headless:true,args:["--no-sandbox","--disable-dev-shm-usage"],
  });
  for(const width of [360,390,768,1440]){
    const ctx=await browser.newContext({
      viewport:{width,height:900},isMobile:width<700,hasTouch:width<700,
      reducedMotion:"reduce",locale:"en-US",
    });
    // Deterministic exchange fixture; never substitute a fabricated quotation.
    // The public Paper RPC is NOT mocked in this test. Its live availability
    // remains a separate backend/operational acceptance check.
    await ctx.route("https://api.hyperliquid.xyz/info",route=>{
      let post;
      try{post=route.request().postDataJSON();}catch{return route.fulfill({status:400,body:"invalid QA request"});}
      if(post?.type==="candleSnapshot"&&post.req?.coin==="BTC"&&post.req?.interval==="4h")
        return route.fulfill({status:200,contentType:"application/json",body:raw});
      return route.fulfill({status:503,body:"QA fixture only covers BTC 4h"});
    });
    await ctx.route("https://telegram.org/js/telegram-web-app.js",route=>
      route.fulfill({status:200,contentType:"application/javascript",
        body:"window.Telegram={WebApp:{initData:''}};"}));
    const page=await ctx.newPage();
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    await page.addInitScript(now=>{
      Date.now=()=>now;
      localStorage.setItem("veto-locale","en");
    },captured);

    // Actual V109 landing and navigation, not the obsolete V11 root-chart.
    await page.goto(address+"/");
    const landing=page.locator('[data-v86-landing="true"]');
    await landing.waitFor({timeout:15000});
    assert.equal(await page.locator(".v10-chart").count(),0,
      "root must load the V109 landing, not a hidden terminal");
    assert.equal(await page.locator('a[href="/register"]').count()>0,true,
      "landing has a real registration entry");
    assert.equal(await page.locator('a[href="/veto-charts"]').count()>0,true,
      "landing links to the live terminal");
    assert.match(await landing.innerText(),/not live quotes|not a live price|illustrative data/i,
      "cinematic illustration is disclosed, never presented as a market feed");

    // Direct deep link must resolve to the same real React terminal.
    await page.goto(address+"/veto-charts/");
    const chart=page.locator("svg.v10-chart");
    await chart.waitFor({state:"visible",timeout:20000});
    await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:15000});
    const bars=Number(await chart.getAttribute("data-bars"));
    const end=Number(await chart.getAttribute("data-end"));
    assert.ok(bars>=20,"enough observed closed candles for chart interpretation");
    assert.ok(fixture.some(row=>row.T===end&&row.T<=captured),
      "last rendered candle is a verifiable CLOSED fixture observation");
    assert.equal(await chart.getAttribute("data-v15-chart-ink"),"obsidian");
    const batch=chart.locator('[data-v79-batched="true"][data-candle-geometry]');
    assert.equal(await batch.count(),1,
      "V79 groups candle bodies/wicks into SVG paths, not outdated rect nodes");
    const rendered=Number(await batch.getAttribute("data-v79-rendered-bars"));
    assert.ok(rendered>=20&&rendered<=bars,"batch renderer preserves visible observed bars");
    assert.equal(await batch.locator("path").count(),4,
      "bull/bear bodies and wicks remain rendered as four paths");

    const theme=page.locator("[data-v43-theme-toggle]");
    await theme.waitFor();
    const workspace=page.locator(".v10-workspace");
    assert.equal(await workspace.getAttribute("data-theme"),"dark");
    await theme.click();
    assert.equal(await workspace.getAttribute("data-theme"),"light");
    assert.equal(await chart.getAttribute("data-v19-chart-theme"),"light");
    assert.equal(Number(await chart.getAttribute("data-end")),end,
      "changing theme cannot mutate the source data");
    if(width===390){
      await page.reload();
      await chart.waitFor({state:"visible",timeout:20000});
      assert.equal(await workspace.getAttribute("data-theme"),"light",
        "mobile theme survives reload");
    }
    await theme.click();
    assert.equal(await workspace.getAttribute("data-theme"),"dark");

    // Isolated Paper Bot entry opens actual lazy-loaded component. This test
    // intentionally never starts a bot, submits an OTP or signs live orders.
    const entry=page.locator("[data-v74-auto-trade-entry]");
    assert.equal(await entry.count(),1,"public review exposes one paper-only CTA");
    await entry.click();
    const paper=page.locator("[data-v75-forward-paper]");
    await paper.waitFor({state:"visible",timeout:15000});
    assert.match(await paper.innerText(),/LIVE PAPER/);
    assert.equal(await paper.locator('[role="dialog"][aria-modal="true"]').count()>=1,true,
      "Paper Bot is accessible as a modal");
    await paper.locator(".v74-at-dismiss").click();
    assert.equal(await paper.count(),0,"Paper Bot dismisses cleanly");

    // Browser mobile overflow check uses the actual chart viewport, not the
    // size of labels or detached offscreen rendering assets.
    const bounds=await chart.boundingBox();
    assert.ok(bounds&&bounds.width>=150&&bounds.x>=-3&&bounds.x+bounds.width<=width+4,
      "chart canvas remains visible within the "+width+"px viewport");
    const measured={width,bars,end,batchBars:rendered,chartWidth:Math.round(bounds.width)};

    // Signup/login and legal routes must resolve; no external email delivery
    // should be triggered in this deterministic UI-only test.
    await page.goto(address+"/register/");
    const account=page.locator("[data-v73-account]");
    await account.waitFor({state:"visible",timeout:15000});
    assert.equal(await account.locator("#vc73-email").count(),1);
    assert.equal(await account.getByRole("button",{name:"Регистрация",exact:true})
      .getAttribute("aria-pressed"),"true");
    const submit=account.getByRole("button",{name:"Продолжить с email"});
    assert.equal(await submit.isDisabled(),true,
      "empty signup cannot send an OTP request");
    if(width===390){
      // Intercept the auth API only for this test. No verification email is
      // delivered; this checks the real UI request mutex, not SMTP readiness.
      let otpRequests=0;
      await ctx.route(/\/auth\/v1\/otp(?:\?.*)?$/,async route=>{
        if(route.request().method()!=="POST")return route.continue();
        otpRequests++;
        assert.equal(new URL(route.request().url()).searchParams.get("redirect_to"),address+"/account",
          "OTP confirmation must return to the requesting site, never localhost defaults");
        await new Promise(resolve=>setTimeout(resolve,250));
        await route.fulfill({status:200,contentType:"application/json",
          headers:{"access-control-allow-origin":"*"},body:"{}"});
      });
      await account.locator("#vc73-email").fill("veto-qa@example.com");
      await submit.click();
      await account.locator("#vc73-email").press("Enter");
      const code=account.locator("#vc73-code");
      await code.waitFor({state:"visible",timeout:10000});
      assert.equal(otpRequests,1,
        "click followed by Enter must issue only one OTP request");
      assert.equal(await account.getByRole("button",{name:"Отправить код повторно"}).count(),0,
        "60-second resend cooldown is active immediately after success");
      await code.fill("123");
      assert.equal(await code.getAttribute("maxlength"),"8",
        "OTP input must never cut an eight-digit email token to six digits");
      assert.equal(await account.getByRole("button",{name:"Подтвердить email"}).isDisabled(),true,
        "short OTP cannot be submitted for verification");
      await code.fill("12345678");
      assert.equal(await account.getByRole("button",{name:"Подтвердить email"}).isDisabled(),false,
        "complete eight-digit OTP is accepted without sending it in QA");
      await page.goto(address+"/account/");
      await account.waitFor({state:"visible",timeout:15000});
      assert.equal(await account.locator("[data-v110-member-dashboard]").count(),0,
        "private dashboard is never displayed without a verified session");
    }
    await page.goto(address+"/login/");
    await account.waitFor({state:"visible",timeout:15000});
    assert.equal(await account.getByRole("button",{name:"Вход",exact:true})
      .getAttribute("aria-pressed"),"true");
    await page.goto(address+"/privacy/");
    await page.locator("main").first().waitFor({state:"visible",timeout:15000});
    assert.ok((await page.locator("main").first().innerText()).length>200,
      "Privacy must contain real policy content");
    assert.deepEqual(errors,[],"no uncaught React errors at "+width+"px");
    evidence.push(measured);
    console.log("PASS V109 RELEASE "+width+"px "+JSON.stringify(measured));
    await ctx.close();
  }
  console.log("PASS V109 release Chromium smoke: captured Hyperliquid, landing, routes, V79, theme, Paper modal, account, legal; browser "+browser.version());
  console.log(JSON.stringify(evidence));
}finally{
  await browser?.close();
  server.kill("SIGTERM");
}