import assert from "node:assert/strict";
import {spawn,spawnSync} from "node:child_process";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {readFileSync} from "node:fs";
import {mkdir} from "node:fs/promises";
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
const memberLocal="http://127.0.0.1:4460";
const memberSite="https://veto-charts-decision-cockpit-qa.onrender.com";
const memberApi="https://gwkuwnjwlquolcnwlxug.supabase.co";
let memberDir,memberServer;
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
  // Separate, disposable member fixture. Never modify the release artifact or
  // weaken the production origin/key checks. The QA site's TLS origin below
  // exists only inside Playwright interception; no hosted QA site is contacted.
  memberDir=mkdtempSync(join(tmpdir(),"veto-v109-member-"));
  const fixtureBuild=spawnSync(process.execPath,[
    root+"node_modules/vite/bin/vite.js","build","--config","review/charts/vite.config.ts",
    "--outDir",memberDir,"--emptyOutDir",
  ],{cwd:root,encoding:"utf8",timeout:180000,maxBuffer:8_000_000,env:{
    ...process.env,
    VITE_VETO_CHARTS_ISOLATED_QA_IDENTITY:"true",
    VITE_VETO_CHARTS_SUPABASE_URL:memberApi,
    VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY:"sb_publishable_V109_FIXTURE_NOT_A_REAL_KEY",
    VITE_VETO_CHARTS_EXISTING_USER_ONLY:"false",
    VITE_VETO_CHARTS_EXISTING_USER_QA:"false",
  }});
  assert.equal(fixtureBuild.status,0,"isolated member fixture build failed: "+(fixtureBuild.stderr??"").slice(-1800));
  memberServer=spawn(process.execPath,[
    root+"node_modules/vite/bin/vite.js","preview","--config","review/charts/vite.config.ts",
    "--outDir",memberDir,"--host","127.0.0.1","--port","4460","--strictPort",
  ],{cwd:root,stdio:"ignore"});
  let memberReady=false;
  for(let attempt=0;attempt<120;attempt++){
    try{memberReady=(await fetch(memberLocal+"/")).ok;}catch{}
    if(memberReady)break;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.ok(memberReady,"isolated member fixture preview unavailable");
  console.log("@@V109_MEMBER_FIXTURE PASS disposable local build");
  browser=await chromium.launch({
    executablePath:process.env.VETO_CHROMIUM_EXECUTABLE||undefined,
    headless:true,args:["--no-sandbox","--disable-dev-shm-usage"],
  });
  for(const width of [360,390,768,829,1440]){
    const ctx=await browser.newContext({
      viewport:{width,height:width===829?690:900},isMobile:width<700||width===829,
      hasTouch:width<700||width===829,deviceScaleFactor:width===829?2.625:1,
      reducedMotion:"reduce",locale:"en-US",serviceWorkers:"block",
    });
    if(width===390){
      // Default deny before specific handlers (Playwright uses last matching
      // route first). Neither production nor QA Supabase receives real calls.
      await ctx.route("**/*",route=>route.abort("blockedbyclient"));
      await ctx.route(address+"/**",route=>route.continue());
      await ctx.route(memberSite+"/**",async route=>{
        const requested=new URL(route.request().url());
        assert.equal(requested.origin,memberSite);
        if(route.request().method()!=="GET")return route.abort("blockedbyclient");
        const response=await fetch(memberLocal+requested.pathname+requested.search,{redirect:"manual"});
        const headers=Object.fromEntries(response.headers);
        delete headers["content-encoding"];delete headers["content-length"];
        await route.fulfill({status:response.status,headers,body:Buffer.from(await response.arrayBuffer())});
      });
      await ctx.routeWebSocket("**/*",socket=>socket.close());
    }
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
    // Account research assertions below use Russian on the 390px member
    // fixture; other widths exercise English auth. Keep terminal/landing EN.
    const accountLocale=width===390?"ru":"en";
    const authLabels=accountLocale==="ru"
      ?{register:"Регистрация",signIn:"Вход",continueEmail:"Продолжить с email",verifyCode:"Подтвердить введённый код",resendEmail:"Отправить письмо повторно"}
      :{register:"Register",signIn:"Sign in",continueEmail:"Continue with email",verifyCode:"Verify entered code",resendEmail:"Resend email"};
    await page.addInitScript(({now,accountLocale})=>{
      Date.now=()=>now;
      const accountRoute=/^\/(?:account|register|login)\/?$/.test(location.pathname);
      localStorage.setItem("veto-locale",accountRoute?accountLocale:"en");
    },{now:captured,accountLocale});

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
    const archive=landing.locator('[data-landing-chart-source="archive"] [data-landing-archive-disclosure]');
    await archive.waitFor({state:"visible",timeout:15000});
    const archiveBounds=await archive.boundingBox();
    assert.ok(archiveBounds&&archiveBounds.width>0&&archiveBounds.x>=-1&&archiveBounds.x+archiveBounds.width<=width+1,
      "Archive disclosure must fit the viewport without clipping");
    assert.match(await archive.innerText(),/recorded evidence.*not live quotes/i,
      "historical market replay is explicitly disclosed, not a market feed");
    assert.ok(await landing.locator(".vl-kinetic__topline").filter({hasText:/ILLUSTRATIVE/}).count()>0,
      "conceptual strategy/source graphics are explicitly illustrative");
    console.log("@@V109_LANDING PASS archived evidence and illustrative graphics");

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

    // Extended research is deliberately collapsed by default. Open the real
    // disclosure instead of inspecting hidden DOM or changing product layout.
    const openSecondaryResearch=async()=>{
      const research=page.locator("details[data-v137-secondary-research]");
      await research.waitFor({state:"visible",timeout:15000});
      if(await research.getAttribute("open")===null){
        const summary=research.locator(":scope > summary");
        assert.equal(await summary.count(),1);
        await summary.click();
      }
      assert.equal(await research.getAttribute("open"),"");
      return research;
    };
    // V125/V126 are actual chart-adjacent UI, never a decorative hidden screenshot.
    // Synthetic candle-only fixtures cannot pretend independent trade/L2 evidence.
    if(width===390){
      const research=await openSecondaryResearch();
      const surface=research.locator("[data-v125-decision-surface]");
      await surface.waitFor({state:"visible",timeout:15000});
      assert.match(await surface.innerText(),/VETO \/ DECISION SURFACE/);
      assert.equal(await surface.getAttribute("data-v125-decision-surface"),"READY");
      console.log("@@V109_DECISION PASS visible conditional research; "+width+"px");
      const radar=page.locator("[data-v126-radar]");
      await radar.waitFor({state:"visible",timeout:15000});
      assert.equal(await radar.getAttribute("data-v126-radar"),"UNAVAILABLE",
        "without independent trade/L2 evidence Radar must be withheld");
      await radar.click();
      assert.equal(await page.locator(".v54-details").isVisible(),true,
        "Radar drill-down opens the actual source-bound Flow panel");
    }
    const workspace=page.locator(".v10-workspace");
    const theme=workspace.locator("[data-v43-theme-toggle]");
    const switchTheme=async()=>{
      if(await theme.isVisible())await theme.click();
      else{
        const more=workspace.locator('.v10-mobile-dock button[aria-expanded]').filter({hasText:/^More$/});
        await more.click();
        const option=workspace.locator("#v64-mobile-more [data-vcd-mobile-theme]");
        await option.waitFor({state:"visible",timeout:10000});
        await option.click();
        await workspace.locator("#v64-mobile-more").waitFor({state:"detached"});
      }
    };
    assert.equal(await workspace.getAttribute("data-theme"),"dark");
    await switchTheme();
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
    await switchTheme();
    assert.equal(await workspace.getAttribute("data-theme"),"dark");
    console.log("@@V109_THEME PASS chart state and theme controls; "+width+"px");

    // Browser mobile overflow check uses the actual chart viewport, not the
    // size of labels or detached offscreen rendering assets.
    const bounds=await chart.boundingBox();
    assert.ok(bounds&&bounds.width>=150&&bounds.x>=-3&&bounds.x+bounds.width<=width+4,
      "chart canvas remains visible within the "+width+"px viewport");
    const measured={width,bars,end,batchBars:rendered,chartWidth:Math.round(bounds.width)};

    // Exercise the current professional More → Paper Workspace route, separately
    // from the legacy chart smoke. Never start a bot, send OTP or place orders.
    await page.goto(address+"/veto-charts/?professional=1");
    const professional=page.locator('.v10-workspace[data-professional-preview="true"]');
    await professional.waitFor({state:"visible",timeout:15000});
    await professional.locator('[data-v27-source-state="ready"]').waitFor({timeout:15000});
    const more=width<=900
      ? professional.locator('.vcd-mobile-dock button[data-vcd-section="more"]')
      : professional.locator('[data-vcd-group="more"] .vcd-desktop-toggle');
    await more.click();
    const paperWorkspace=professional.locator(".vcd-paper-workspace");
    const paperSummary=paperWorkspace.locator(":scope > summary");
    assert.equal(await paperSummary.count(),1,"Paper Workspace owns exactly one direct disclosure");
    await paperSummary.click();
    assert.equal(await paperWorkspace.getAttribute("open"),"","Paper Workspace opens independently of HELIX Paper");
    const entry=paperWorkspace.getByRole("button",{name:"Paper Bot",exact:true});
    assert.equal(await entry.count(),1,"member-enabled professional review exposes one paper CTA");
    await entry.click();
    const paper=professional.locator('[data-v74-native-host] [data-v75-forward-paper]');
    await paper.waitFor({state:"visible",timeout:15000});
    assert.match(await paper.locator("#v75-title").innerText(),/PAPER BOT.*no live orders/i);
    assert.match(await paper.locator(".v74-at-private").innerText(),/VIRTUAL · PAPER ONLY/);
    assert.equal(await paper.locator('[role="dialog"][aria-modal="true"]').count()>=1,true,
      "Paper Bot is accessible as a modal");
    await paper.locator(".v74-at-dismiss").click();
    await professional.locator("[data-v74-native-host]").waitFor({state:"detached"});
    console.log("@@V109_PAPER PASS professional More workspace; "+width+"px");

    // Signup/login and legal routes must resolve; no external email delivery
    // should be triggered in this deterministic UI-only test.
    const memberAddress=width===390?memberSite:address;
    await page.goto(memberAddress+"/register/");
    const account=page.locator("[data-v73-account]");
    await account.waitFor({state:"visible",timeout:15000});
    assert.equal(await account.locator("#vc73-email").count(),1);
    assert.equal(await account.getByRole("button",{name:authLabels.register,exact:true})
      .getAttribute("aria-pressed"),"true");
    const submit=account.getByRole("button",{name:authLabels.continueEmail,exact:true});
    assert.equal(await submit.isDisabled(),true,
      "empty signup cannot send an OTP request");
    if(width===390){
      // Intercept the auth API only for this test. No verification email is
      // delivered; this checks the real UI request mutex, not SMTP readiness.
      let otpRequests=0;
      await ctx.route(/\/auth\/v1\/otp(?:\?.*)?$/,async route=>{
        if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers:{
          "access-control-allow-origin":"*","access-control-allow-methods":"POST,OPTIONS",
          "access-control-allow-headers":"apikey,authorization,content-type,x-client-info,x-supabase-api-version",
        }});
        if(route.request().method()!=="POST")return route.abort("blockedbyclient");
        otpRequests++;
        assert.equal(new URL(route.request().url()).searchParams.get("redirect_to"),memberAddress+"/account",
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
      assert.equal(await account.getByRole("button",{name:authLabels.resendEmail,exact:true}).count(),0,
        "60-second resend cooldown is active immediately after success");
      const resendCooldown=account.locator(".vc75-otp-actions").getByRole("button",{name:/^Повтор через \d+ сек\.$|^Resend in \d+ sec\.$/});
      assert.equal(await resendCooldown.count(),1,"visible resend countdown is present");
      assert.equal(await resendCooldown.isDisabled(),true,"resend is actually disabled during cooldown");
      await code.fill("123");
      assert.equal(await code.getAttribute("maxlength"),"8",
        "OTP input must never cut an eight-digit email token to six digits");
      assert.equal(await account.getByRole("button",{name:authLabels.verifyCode,exact:true}).isDisabled(),true,
        "short OTP cannot be submitted for verification");
      await code.fill("12345678");
      assert.equal(await account.getByRole("button",{name:authLabels.verifyCode,exact:true}).isDisabled(),false,
        "complete eight-digit OTP is accepted without sending it in QA");
      await code.fill("123456");
      assert.equal(await account.getByRole("button",{name:authLabels.verifyCode,exact:true}).isDisabled(),false,
        "valid six-digit OTP can also be submitted to Supabase Auth");
      await code.fill("1234567");
      assert.equal(await account.getByRole("button",{name:authLabels.verifyCode,exact:true}).isDisabled(),true,
        "unsupported seven-digit OTP is withheld");
      await page.goto(memberAddress+"/account/");
      await account.waitFor({state:"visible",timeout:15000});
      assert.equal(await account.locator("[data-v110-member-dashboard]").count(),0,
        "private dashboard is never displayed without a verified session");
    }
    await page.goto(memberAddress+"/login/");
    await account.waitFor({state:"visible",timeout:15000});
    assert.equal(await account.getByRole("button",{name:authLabels.signIn,exact:true})
      .getAttribute("aria-pressed"),"true");
    console.log("@@V109_AUTH PASS signup/login mode; "+accountLocale+"; "+width+"px");
    await page.goto(memberAddress+"/privacy/");
    await page.locator("main").first().waitFor({state:"visible",timeout:15000});
    assert.ok((await page.locator("main").first().innerText()).length>200,
      "Privacy must contain real policy content");
    if(width===390){
      // Authenticated member QA uses a synthetic session and intercepted API
      // responses. No real customer tokens, accounts or database writes.
      const fakeUserId="00000000-0000-4000-a000-000000000123";
      const fakeUser={
        id:fakeUserId, aud:"authenticated",role:"authenticated",
        email:"veto-mobile-qa@example.test", email_confirmed_at:"2026-01-01T00:00:00Z",
        created_at:"2026-01-01T00:00:00Z",
        app_metadata:{provider:"email",providers:["email"]},user_metadata:{},
      };
      const allowCors={
        "access-control-allow-origin":"*",
        "access-control-allow-headers":"apikey, authorization, content-type, x-client-info, accept-profile, content-profile, prefer",
        "access-control-allow-methods":"GET,POST,PATCH,DELETE,OPTIONS",
      };
      await ctx.route(/\/auth\/v1\/user(?:\?.*)?$/,async route=>{
        if(route.request().method()==="OPTIONS")
          return route.fulfill({status:204,headers:allowCors});
        await route.fulfill({status:200,headers:allowCors,
          contentType:"application/json",body:JSON.stringify(fakeUser)});
      });
      await ctx.route(/\/rest\/v1\/vc_(profiles|watchlist|entitlements|chart_presets)(?:\?.*)?$/,async route=>{
        if(route.request().method()==="OPTIONS")
          return route.fulfill({status:204,headers:allowCors});
        const pathname=new URL(route.request().url()).pathname;
        let payload;
        if(route.request().method()==="POST")payload={};
        else if(pathname.endsWith("/vc_profiles"))
          payload={display_name:"QA Researcher",locale:"ru"};
        else if(pathname.endsWith("/vc_watchlist"))
          payload=[{symbol:"BTC"},{symbol:"ETH"}];
        else if(pathname.endsWith("/vc_entitlements"))
          payload={tier:"FREE",active_until:null};
        else payload={symbol:"BTC",interval:"4h",theme:"dark",mode:"intelligence",
          layers:["levels","structure"],updated_at:"2026-11-09T10:00:00Z"};
        await route.fulfill({status:200,headers:allowCors,
          contentType:"application/json",body:JSON.stringify(payload)});
      });
      const exp=Math.floor(captured/1000)+86400;
      const fakeJwt="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9."+
        Buffer.from(JSON.stringify({sub:fakeUserId,role:"authenticated",exp})).toString("base64url")+".qa";
      await page.evaluate(({fakeJwt,exp,fakeUser})=>{
        localStorage.setItem("sb-gwkuwnjwlquolcnwlxug-auth-token",JSON.stringify({
          access_token:fakeJwt,token_type:"bearer",
          refresh_token:"qa-refresh-token",expires_in:86400,expires_at:exp,user:fakeUser,
        }));
        // Today resume is explicit and owner-scoped, not the shared chart cache.
        localStorage.setItem("veto:today:resume:v1:"+fakeUser.id,JSON.stringify({
          symbol:"BTC",interval:"4h",savedAt:Date.now(),
        }));
        localStorage.setItem("veto:today:resume:v1:00000000-0000-4000-a000-000000000999",JSON.stringify({
          symbol:"ETH",interval:"1h",savedAt:Date.now(),
        }));
        localStorage.setItem("veto-terminal-v19-theme","dark");
      },{fakeJwt,exp,fakeUser});
      await page.goto(memberAddress+"/account/");
      const memberArea=page.locator("[data-v111-member-shell]");
      await memberArea.waitFor({state:"visible",timeout:15000});
      assert.match(await memberArea.innerText(),/QA Researcher/,
        "signed-in dashboard must use persisted profile, not synthetic UI stats");
      const resume=memberArea.locator(".ve-resume");
      await resume.getByText("BTC · 4H",{exact:true}).waitFor({state:"visible",timeout:15000});
      assert.doesNotMatch(await resume.innerText(),/ETH · 1H/,"another owner's shortcut never appears");
      const resumeLink=await resume.getByRole("link").getAttribute("href");
      const target=new URL(resumeLink,memberAddress);
      assert.equal(target.pathname,"/veto-charts");
      assert.equal(target.searchParams.get("market"),"BTC");
      assert.equal(target.searchParams.get("interval"),"4h");
      const memberPicker=memberArea.locator("details.vi-member-select");
      assert.equal(await memberPicker.isVisible(),true,
        "member area exposes the responsive section picker on phones");
      const selectMemberSection=async id=>{
        if(await memberPicker.getAttribute("open")===null)await memberPicker.locator(":scope > summary").click();
        const item=memberPicker.locator('[data-pcc-mobile-nav="'+id+'"]');
        assert.equal(await item.count(),1,"unique mobile navigation item");
        await item.click();
        await memberArea.locator('[data-pcc-section="'+id+'"]').waitFor({state:"visible",timeout:15000});
        assert.equal(await memberPicker.getAttribute("open"),null,"picker closes after selection");
        assert.equal(await item.getAttribute("aria-current"),"page");
      };
      console.log("@@V109_MEMBER PASS verified profile and owner-scoped Today shortcut");
      // V127: real React Watch Center reads the same validated browser archive.
      // Neither the cabinet nor a mock server advances or writes the watch.
      const watchSpan=14_400_000;
      const watchAnchor=Math.floor(captured/watchSpan)*watchSpan-1;
      const deviceWatch={
        id:"qa-device-watch",symbol:"BTC",interval:"4h",
        levelKind:"resistance",threshold:105.25,confirmationBars:2,
        createdAt:watchAnchor+1000,anchorCloseTime:watchAnchor,
        lastEvaluatedAt:watchAnchor,consecutiveCloses:0,confirmingBars:[],
        status:"WATCHING",confirmedAt:null,source:"LOCAL_ONLY",
      };
      const watchKey="veto-charts-scenario-watches-v1:v2:account:"+encodeURIComponent(fakeUserId);
      const legacyKey="veto-charts-scenario-watches-v1";
      const otherWatchKey=legacyKey+":v2:account:00000000-0000-4000-a000-000000000999";
      const legacyWatch=JSON.stringify([{...deviceWatch,id:"qa-legacy-watch",threshold:777.77}]);
      const otherWatch=JSON.stringify([{...deviceWatch,id:"qa-other-watch",threshold:888.88}]);
      await page.evaluate(({key,w,legacyKey,legacyWatch,otherWatchKey,otherWatch})=>{
        window.localStorage.setItem(key,JSON.stringify([w]));
        window.localStorage.setItem(legacyKey,legacyWatch);
        window.localStorage.setItem(otherWatchKey,otherWatch);
      },{key:watchKey,w:deviceWatch,legacyKey,legacyWatch,otherWatchKey,otherWatch});
      await selectMemberSection("watch");
      const watchCenter=page.locator('[data-v127-watch-center="ready"]');
      await watchCenter.waitFor({state:"visible",timeout:15000});
      assert.equal(await watchCenter.locator('[data-v127-status="WATCHING"]').count(),1,
        "V127 shows the one source-valid saved device watch");
      assert.match(await watchCenter.innerText(),/BTC \/ 4H/,
        "Watch Center reveals the observed instrument, not an inferred signal");
      const watchLink=new URL(await watchCenter.locator("a.vc127-chart-link").getAttribute("href"),memberAddress);
      assert.equal(watchLink.pathname,"/veto-charts");
      assert.equal(watchLink.searchParams.get("market"),"BTC");
      assert.equal(watchLink.searchParams.get("interval"),"4h");
      assert.equal(watchLink.searchParams.get("lang"),"ru");
      assert.doesNotMatch(await watchCenter.innerText(),/777[.,]77|888[.,]88/,"legacy and other-owner watches are excluded");
      assert.match(await watchCenter.innerText(),/Работает только при открытом терминале/,
        "Watch Center discloses that background monitoring is unavailable");
      const originalDeviceWatch=JSON.stringify([deviceWatch]);
      await page.evaluate(key=>{
        window.localStorage.setItem(key,"{BROKEN");
        window.dispatchEvent(new Event("focus"));
      },watchKey);
      await page.locator('[data-v127-watch-center="blocked"]')
        .waitFor({state:"visible",timeout:15000});
      assert.match(await page.locator('[data-v127-watch-center="blocked"]').innerText(),/Архив наблюдений недоступен/,
        "corrupt archive is withheld rather than silently replaced");
      assert.equal(await page.evaluate(key=>
        window.localStorage.getItem(key),watchKey),"{BROKEN",
        "account read-only Watch Center never rewrites corrupt data");
      await page.evaluate(({key,raw})=>{
        window.localStorage.setItem(key,raw);
        window.dispatchEvent(new Event("focus"));
      },{key:watchKey,raw:originalDeviceWatch});
      await watchCenter.waitFor({state:"visible",timeout:15000});
      assert.equal(await watchCenter.locator('[data-v127-status="WATCHING"]').count(),1);
      assert.deepEqual(await page.evaluate(keys=>keys.map(key=>localStorage.getItem(key)),[legacyKey,otherWatchKey]),
        [legacyWatch,otherWatch],"read-only recovery leaves other archives unchanged");
      console.log("@@V109_WATCH PASS owner archive, isolated legacy and corrupt read-only recovery");
      // Public and private Paper responses are isolated in QA; no real runs are touched.
      const qaFill={id:"qa-paper-fill",action:"CLOSE",market_price:100,
        recorded_at:"2026-11-02T12:00:00Z",observed_at:"2026-11-02T12:00:00Z",
        modeled_price:100,notional_usd:100,fee_usd:.5,pnl_usd:-1,reason:"QA_VERIFIED_PAPER"};
      const qaRun={id:"qa-paper-run",public_observer:false,symbol:"BTC",
        strategy:"MOMENTUM",status:"RUNNING",created_at:"2026-11-01T12:00:00Z",
        last_observed_at:"2026-11-02T12:00:00Z",initial:1000,equity:999,
        realized:-1,fees:.5,high_water:1000,qty:0,basis:0,cash:999,
        last_price:100,risk_mode:"balanced",last_decision:"WAIT",
        last_reason:"QA_WAIT",tick_count:1,
        ticks:[{slot:"2026-11-02T12:00:00Z",observed_at:"2026-11-02T12:00:00Z",
          recorded_at:"2026-11-02T12:00:00Z",market_price:100,equity_usd:999,
          decision:"WAIT",reason:"QA_WAIT",source:"QA_FIXTURE"}],fills:[qaFill]};
      const qaPublic={...qaRun,id:"qa-public-run",public_observer:true,
        strategy:"VETO_GUARDED",equity:988};
      await ctx.route(/\/rest\/v1\/rpc\/veto_chart_paper_observer(?:\?.*)?$/,route=>
        route.fulfill({status:200,headers:allowCors,contentType:"application/json",
          body:JSON.stringify({...qaPublic,id:"qa-primary-observer"})}));
      // A private RPC must never include public observer rows and must
      // carry the explicit mode discriminator. The old V109 fixture did
      // neither, so the current fail-closed implementation rightly rejected
      // it. Keep the browser smoke's success path source-accurate.
      let privatePaperResponse="verified";
      await ctx.route(/\/rest\/v1\/rpc\/veto_chart_paper_dashboard(?:\?.*)?$/,route=>
        route.fulfill({status:200,headers:allowCors,contentType:"application/json",
          body:JSON.stringify(privatePaperResponse==="verified"
            ?{mode:"FORWARD_PAPER",runs:[qaRun]}
            :{mode:"FORWARD_PAPER",runs:[qaRun,qaPublic]})}));
      await ctx.route(/\/rest\/v1\/rpc\/veto_chart_paper_public_runs(?:\?.*)?$/,route=>
        route.fulfill({status:200,headers:allowCors,contentType:"application/json",
          body:JSON.stringify({runs:[qaPublic]})}));
      // V115 server receipts: synthetic, strict owner/public visibility and
      // two cursor pages. This fixture is NEVER used in production code.
      await ctx.route(/\/rest\/v1\/rpc\/veto_chart_paper_evidence(?:\?.*)?$/,async route=>{
        const input=route.request().postDataJSON();
        const isPublic=input.p_run_id==="qa-public-run";
        const older=!!input.p_before;
        const lastSlot=older?"2026-11-02T11:58:00Z":"2026-11-02T11:59:00Z";
        const firstFill={id:older?"qa-paper-fill-v115-older":"qa-paper-fill-v115-1",slot:older?lastSlot:"2026-11-02T12:00:00Z",
          action:"CLOSE",symbol:"BTC",modeled_price:100,
          market_price:100,notional_usd:100,fee_usd:0.5,pnl_usd:-1,
          reason:older?"QA_OLDER_PAGE":"QA_LATEST_HISTORY",recorded_at:"2026-11-02T12:00:00Z"};
        const payload={schema_version:1,mode:"FORWARD_PAPER_EVIDENCE",
          id:input.p_run_id,public_observer:isPublic,
          symbol:"BTC",strategy:isPublic?"VETO_GUARDED":"MOMENTUM",status:"RUNNING",
          created_at:"2026-11-01T12:00:00Z",last_observed_at:"2026-11-02T12:00:00Z",
          initial_usd:1000,equity_usd:isPublic?988:999,realized_usd:-1,fees_usd:8,
          full_fill_count:128,full_closed_count:64,full_profitable_closed_count:26,
          closed_pnl_usd:-22,closed_win_rate_pct:40.63,closed_profit_factor:0.73,
          tick_count:2799,observed_since:"2026-11-01T12:00:00Z",
          observed_until:"2026-11-02T12:00:00Z",observed_days:1,
          minute_coverage_pct:98,largest_gap_minutes:12,
          max_observed_drawdown_pct:3.15,feed_fresh:false,
          forward_sample_minimums_met:false,
          eligible_for_real_trading:false,independent_performance_proof:false,
          equity_samples:[{at:"2026-11-01T12:00:00Z",equity:1000},
            {at:"2026-11-02T12:00:00Z",equity:isPublic?988:999}],
          fills:older?[firstFill]:[firstFill,
            {...firstFill,id:"qa-paper-fill-v115-2",slot:lastSlot,
              reason:"QA_LATEST_SECOND",action:"BUY",pnl_usd:0}],
          has_more:!older,next_before:older?null:lastSlot};
        await route.fulfill({status:200,headers:allowCors,contentType:"application/json",
          body:JSON.stringify(payload)});
      });
      await ctx.route(/\/rest\/v1\/rpc\/veto_chart_paper_surveillance(?:\?.*)?$/,async route=>{
        const data=route.request().postDataJSON();
        const publicObserver=data.p_run_id==="qa-public-run";
        const at="2026-11-02T12:00:00Z";
        const windows=[0,1].map(i=>{
          const end=Date.parse(at)-i*86400000,start=end-86400000;
          const ticks=1435-i;
          return {
            label:i===0?"LATEST_24H":"PRIOR_24H",
            start_at:new Date(start).toISOString(),end_at:new Date(end).toISOString(),
            first_observed_at:new Date(start).toISOString(),last_observed_at:new Date(end-60000).toISOString(),
            observed_ticks:ticks,coverage_pct:Number((ticks*100/1440).toFixed(2)),closed_trades:5-i,
            first_equity:1000,last_equity:990-i*5,return_pct:-1-i*.5,
            max_drawdown_pct:3.2+i*.5,largest_missing_minutes:3+i,
          };
        });
        const payload={schema_version:1,mode:"PAPER_RESEARCH_SURVEILLANCE",
          run_id:data.p_run_id,public_observer:publicObserver,
          symbol:"BTC",strategy:publicObserver?"VETO_GUARDED":"MOMENTUM",
          as_of:at,fresh:true,windows,review_reason:"INSUFFICIENT_CLOSED_TRADES",
          needs_review:false,evaluator_source_version:null,
          evaluator_source_version_status:"UNATTESTED_HISTORY",
          versioned_ticks_48h:0,unversioned_ticks_48h:2869,
          distinct_evaluator_versions_48h:0,
          execution_risk_policy_version:"NOT_ATTESTED",
          historical_strategy_changes_verified:false,
          eligible_for_real_trading:false,statistical_significance_verified:false};
        await route.fulfill({status:200,headers:allowCors,contentType:"application/json",
          body:JSON.stringify(payload)});
      });
      // V117 is checked with synthetic isolated receipts: the browser cannot
      // access real Paper accounts or edit the database during release QA.
      await ctx.route(/\/rest\/v1\/rpc\/veto_chart_paper_audit_status(?:\?.*)?$/,async route=>{
        const params=route.request().postDataJSON();
        const publicObserver=params.p_run_id==="qa-public-run";
        const payload={
          schema_version:1,mode:"PAPER_AUDIT_CHAIN_V117",
          run_id:params.p_run_id,public_observer:publicObserver,
          recorded_events:6,first_recorded_slot:"2026-11-02T11:58:00Z",
          last_recorded_slot:"2026-11-02T12:00:00Z",
          chain_head_sha256:"a".repeat(64),
          invalid_chain_links:0,source_payload_mismatches:0,
          local_integrity:"IN_DATABASE_CHAIN_MATCHES",
          execution_policy_versions:1,evaluator_source_versions:1,
          tagged_events:6,unversioned_events:0,
          historical_events_backfilled:false,
          external_immutable_archive_verified:false,eligible_for_real_trading:false,
        };
        await route.fulfill({status:200,headers:allowCors,contentType:"application/json",
          body:JSON.stringify(payload)});
      });
      // V125 account separates the owner Paper control plane from the public observer.
      await selectMemberSection("bots");
      const inlinePaper=page.locator(".v75-embedded[data-v75-forward-paper]");
      await inlinePaper.waitFor({state:"visible",timeout:15000});
      assert.equal(await inlinePaper.locator(".v74-at-panel").getAttribute("role"),null,
        "embedded Paper control is an accessible page section, not a modal");
      const ownerRuns=inlinePaper.locator(".v75-select-run button")
        .filter({hasText:"BTC / MOMENTUM"});
      await ownerRuns.first().waitFor({state:"visible",timeout:15000});
      assert.equal(await ownerRuns.count(),1,"owner run appears exactly once");
      assert.equal(await inlinePaper.locator(".v75-public-arena-agent").count(),1,
        "public run selector excludes server-owned nonpublic rows");
      await ownerRuns.first().click();
      assert.match(await inlinePaper.innerText(),/QA_WAIT/,
        "Paper view explains the real owner-selected decision fixture");
      await selectMemberSection("overview");
      await page.locator('[data-v125-pulse="ready"]').waitFor({state:"visible",timeout:15000});
      assert.equal(await page.locator(".vc125-pulse-stats strong").first().innerText(),"1",
        "Command Center counts only owner-scoped Paper runs, not public observers");
      const pulse=page.locator('[data-v125-pulse="ready"]');
      const pulseStats=pulse.locator(".vc125-pulse-stats > div");
      assert.equal(await pulseStats.nth(1).locator("strong").innerText(),"0","no fresh owner runs");
      assert.equal(await pulseStats.nth(2).locator("strong").innerText(),"1","one stale owner run");
      assert.match(await pulseStats.nth(2).innerText(),/ОЖИДАЮТ ОБНОВЛЕНИЯ/,
        "stale Paper heartbeat remains visibly stale");
      const botPreview=page.locator("[data-v128-bot-card]");
      assert.equal(await botPreview.count(),1,
        "V128 shows exactly one owner-scoped Paper run, not the public observer");
      assert.match(await botPreview.innerText(),/MOMENTUM|Momentum 5\/20/,
        "per-bot card shows its real server-side strategy");
      assert.equal(await botPreview.getAttribute("data-v128-bot-status"),"not-live");
      assert.equal(await botPreview.locator('[data-v175-paper-snapshot="historical"]').count(),1);
      assert.match(await botPreview.innerText(),/ОЖИДАНИЕ СЕРВЕРА/,
        "stale Paper runs cannot look live in the dashboard");
      console.log("@@V109_PULSE PASS owner-only stale ledger and historical disclosure");
      // A mixed public/private response must fail closed, NOT silently filter
      // the public run into an apparently verified personal dashboard.
      privatePaperResponse="mixed";
      await selectMemberSection("bots");
      await selectMemberSection("overview");
      const blockedPulse=page.locator('[data-v125-pulse="error"]');
      await blockedPulse.waitFor({state:"visible",timeout:15000});
      assert.equal(await blockedPulse.locator("[data-v128-bot-card]").count(),0,
        "unverified private RPC must never expose another owner's ledger");
      assert.match(await blockedPulse.innerText(),/Не удалось подтвердить состояние Paper-запусков/,
        "untrusted owner dashboard is unavailable, not an empty account");
      privatePaperResponse="verified";
      await blockedPulse.getByRole("button",{name:"Повторить проверку"}).click();
      await page.locator('[data-v125-pulse="ready"]').waitFor({state:"visible",timeout:15000});
      assert.equal(await botPreview.count(),1,
        "explicit retry restores only the verified owner-scoped Paper ledger");
      await botPreview.getByRole("button",{name:"Открыть бота"}).click();
      const focusedPaper=page.locator(".v75-embedded[data-v75-forward-paper]");
      await focusedPaper.waitFor({state:"visible",timeout:15000});
      // RPC is asynchronous: a visible workspace initially displays the
      // public observer until the owner-scoped dashboard resolves.
      await focusedPaper.locator('.v75-select-run button[aria-pressed="true"]')
        .filter({hasText:"BTC / MOMENTUM"})
        .waitFor({state:"visible",timeout:15000});
      assert.match(await focusedPaper.innerText(),/QA_WAIT/,
        "V128 owner bot-card navigation selects a real owner run");
      // Actual responsive UI geometry on the signed-in *React* account/Paper
      // screen, not a CSS-only screenshot. The Paper ledger's table may have
      // intentional internal horizontal scrolling; the DOCUMENT must not.
      // These widths include the narrow Galaxy Fold portrait state.
      for(const deviceWidth of [320,360,375,390,430]){
        await page.setViewportSize({width:deviceWidth,height:900});
        const geometry=await page.evaluate(()=>{
          const paper=document.querySelector(".v75-embedded[data-v75-forward-paper]");
          const account=document.querySelector(".vc111-content");
          const menu=document.querySelector(".vi-member-select");
          const b=paper?.getBoundingClientRect();
          return {
            innerWidth:window.innerWidth,
            documentWidth:document.documentElement.scrollWidth,
            bodyWidth:document.body.scrollWidth,
            paperX:b?.left??null,paperRight:b?.right??null,
            accountWidth:account?.clientWidth??null,
            tableScroll:Array.from(document.querySelectorAll(".v75-scroll-x"))
              .some(table=>table.scrollWidth>table.clientWidth),
            mobileNavVisible:!!menu&&getComputedStyle(menu).display!=="none",
            paperDetails:(()=>{
              const panel=paper?.querySelector(".v75-engine-panel");
              const cells=Array.from(panel?.querySelectorAll(".v75-engine-metrics>div")??[]);
              const bounds=panel?.getBoundingClientRect();
              const chip=paper?.querySelector(".v75-live-chip");
              const live=paper?.querySelector(".v75-live-command");
              const statCards=Array.from(paper?.querySelectorAll(".v75-stat-grid>div")??[]);
              const inside=(e,container)=>{
                const rect=e.getBoundingClientRect();
                return !!container&&rect.left>=container.left-2&&rect.right<=container.right+2;
              };
              return {
                evidenceCards:cells.length,
                evidenceSingleColumn:cells.length===5&&cells.every((cell,i)=>
                  i===0||cell.getBoundingClientRect().top>=
                    cells[i-1].getBoundingClientRect().bottom-2),
                evidenceInside:cells.every(e=>inside(e,bounds)),
                evidenceNoContentClip:cells.every(e=>e.scrollWidth<=e.clientWidth+2),
                chipNoOverflow:!!chip&&chip.scrollWidth<=chip.clientWidth+2,
                liveNoOverflow:!!live&&live.scrollWidth<=live.clientWidth+2,
                statsNoClip:statCards.every(e=>e.scrollWidth<=e.clientWidth+2),
              };
            })(),
          };
        });
        assert.ok(geometry.documentWidth<=deviceWidth+3&&geometry.bodyWidth<=deviceWidth+3,
          "Account/Paper spills beyond "+deviceWidth+"px: "+JSON.stringify(geometry));
        assert.ok(geometry.paperX!==null&&geometry.paperX>=-3&&
          geometry.paperRight<=deviceWidth+3,
          "embedded Paper must stay inside viewport: "+JSON.stringify(geometry));
        assert.equal(geometry.mobileNavVisible,true,
          "signed-in mobile navigation stays visible at "+deviceWidth+"px");
        assert.equal(geometry.paperDetails.evidenceCards,5,
          "all five Paper evidence diagnostics are present: "+JSON.stringify(geometry));
        assert.equal(geometry.paperDetails.evidenceSingleColumn,true,
          "Fold evidence must be one readable column: "+JSON.stringify(geometry));
        for(const measure of ["evidenceInside","evidenceNoContentClip",
                              "chipNoOverflow","liveNoOverflow","statsNoClip"]){
          assert.equal(geometry.paperDetails[measure],true,
            "Fold Paper "+measure+" fails: "+JSON.stringify(geometry));
        }
        const qaScreenshots=process.env.VETO_CHARTS_QA_SCREENSHOTS;
        if(qaScreenshots){
          await mkdir(qaScreenshots,{recursive:true});
          await page.screenshot({path:qaScreenshots+"/paper-account-"+deviceWidth+".png",
            fullPage:true,animations:"disabled"});
        }
        console.log("PASS Account/Paper responsive geometry "+deviceWidth+"px: "+
          JSON.stringify(geometry));
      }
      // Check expanded Fold/tablet widths without requiring the mobile dock
      // at 820px. These are actual React elements, not isolated HTML fixtures.
      for(const deviceWidth of [600,700,820]){
        await page.setViewportSize({width:deviceWidth,height:900});
        const layout=await page.evaluate(()=>{
          const host=document.querySelector(".v75-embedded[data-v75-forward-paper]");
          const b=host?.getBoundingClientRect();
          return {width:window.innerWidth,
            documentWidth:document.documentElement.scrollWidth,
            bodyWidth:document.body.scrollWidth,
            paperLeft:b?.left??null,paperRight:b?.right??null};
        });
        assert.ok(layout.documentWidth<=deviceWidth+3&&layout.bodyWidth<=deviceWidth+3&&
          layout.paperLeft!==null&&layout.paperLeft>=-3&&layout.paperRight<=deviceWidth+3,
          "expanded Fold/Tablet Paper overflow: "+JSON.stringify(layout));
        console.log("PASS Paper expanded viewport "+deviceWidth+"px: "+JSON.stringify(layout));
      }
      // Actual browser QA for the Paper settings used by Fold owners:
      // do not submit START, mutate SQL, or fake an exchange execution.
      await focusedPaper.locator(".v75-select-run button.new").click();
      const settings=page.locator('[data-v75-forward-paper] .v75-drawer[role="dialog"]');
      await settings.waitFor({state:"visible",timeout:15000});
      assert.equal(await settings.locator("fieldset.v75-select-group").count(),3,
        "market/strategy/risk are real keyboard-accessible fieldsets");
      assert.equal(await settings.locator("fieldset.v75-select-group legend").count(),3);
      assert.equal(await settings.locator(".v75-risk-choice button").count(),3);
      for(const deviceWidth of [320,360,375,390,430,600,700,820]){
        await page.setViewportSize({width:deviceWidth,height:900});
        const riskGeometry=await page.evaluate(()=>{
          const panel=document.querySelector(".v75-drawer[role='dialog']");
          const risk=panel?.querySelector(".v75-risk-choice");
          const buttons=Array.from(risk?.querySelectorAll("button")??[]);
          const p=panel?.getBoundingClientRect();
          const g=risk?.getBoundingClientRect();
          return {
            viewport:window.innerWidth,
            scrollWidth:document.documentElement.scrollWidth,
            dialogLeft:p?.left??null,dialogRight:p?.right??null,
            riskLeft:g?.left??null,riskRight:g?.right??null,
            buttons:buttons.map(el=>{
              const r=el.getBoundingClientRect();
              return {left:r.left,right:r.right,width:r.width,height:r.height,
                clipped:el.scrollWidth>el.clientWidth+2,
                label:el.textContent?.trim()??""};
            }),
          };
        });
        assert.equal(riskGeometry.buttons.length,3,
          "all risk profiles remain visible at "+deviceWidth+"px");
        assert.ok(riskGeometry.scrollWidth<=deviceWidth+3 &&
          riskGeometry.dialogLeft!==null&&riskGeometry.dialogLeft>=-3 &&
          riskGeometry.dialogRight<=deviceWidth+3,
          "Paper risk settings must not widen viewport: "+JSON.stringify(riskGeometry));
        assert.ok(riskGeometry.riskLeft!==null&&
          riskGeometry.riskLeft>=riskGeometry.dialogLeft-2 &&
          riskGeometry.riskRight<=riskGeometry.dialogRight+2 &&
          riskGeometry.buttons.every(btn=>btn.width>=150&&btn.height>=44&&
            btn.left>=riskGeometry.riskLeft-2&&
            btn.right<=riskGeometry.riskRight+2&&!btn.clipped),
          "Fold risk profiles must be full-width and touch accessible: "+
            JSON.stringify(riskGeometry));
        const screenshots=process.env.VETO_CHARTS_QA_SCREENSHOTS;
        if(screenshots){
          await mkdir(screenshots,{recursive:true});
          await page.screenshot({
            path:screenshots+"/paper-risk-settings-"+deviceWidth+".png",
            animations:"disabled"});
        }
        console.log("PASS Paper risk fieldsets "+deviceWidth+"px: "+
          JSON.stringify(riskGeometry));
      }
      // These are local option changes only; NEVER click the START control.
      const aggressiveRisk=settings.locator(".v75-risk-choice button")
        .filter({hasText:"Агрессивный"});
      await aggressiveRisk.click();
      assert.equal(await aggressiveRisk.getAttribute("aria-pressed"),"true",
        "touch selection sets the actual Paper risk state");
      const conservativeRisk=settings.locator(".v75-risk-choice button")
        .filter({hasText:"Консервативный"});
      await conservativeRisk.focus();
      await page.keyboard.press("Enter");
      assert.equal(await conservativeRisk.getAttribute("aria-pressed"),"true",
        "keyboard Enter selects the correct Paper risk profile");
      await settings.locator(".v75-drawer-header button").click();
      await page.setViewportSize({width,height:900});
      await selectMemberSection("journal");
      const journal=page.locator("[data-v112-paper-journal]");
      await journal.waitFor({state:"visible"});
      // The container mounts before the owner identity + RPC + identity checks finish.
      // Await the actual receipt, not merely the visible loading shell. Keep the
      // content and owner isolation assertions fail-closed on missing records.
      await journal.locator(".vc112-scroll tbody tr").filter({hasText:"QA_VERIFIED_PAPER"})
        .waitFor({state:"visible",timeout:40000});
      assert.match(await journal.innerText(),/QA_VERIFIED_PAPER/,
        "paper journal shows actual owner-scoped server receipts");
      assert.doesNotMatch(await journal.innerText(),/VETO_GUARDED/,
        "owner journal rejects public observer rows");
      const proof=journal.locator("[data-v115-paper-evidence]");
      await proof.locator(".vc115-metrics").waitFor({state:"visible",timeout:14000});
      const ownerAudit=proof.locator("[data-v117-audit]");
      await ownerAudit.locator(".vc117-metrics").waitFor({state:"visible",timeout:13000});
      assert.match(await ownerAudit.innerText(),/Внутренняя цепочка и исходные строки совпадают/,
        "V117 owner receipts are displayed without inventing immutable third-party audit");
      assert.match(await ownerAudit.innerText(),/не независимый неизменяемый архив/,
        "V117 explicitly discloses the same-database trust limitation");
      const ownerMonitor=proof.locator("[data-v116-surveillance]");
      await ownerMonitor.locator(".vc116-windows").waitFor({state:"visible",timeout:12000});
      assert.equal(await ownerMonitor.locator(".vc116-windows article").count(),2,
        "V116 shows two fixed 24h windows in owner Paper");
      assert.match(await ownerMonitor.innerText(),/История без подтверждённой версии/,
        "legacy Paper observations cannot gain invented strategy version receipts");
      assert.match(await ownerMonitor.innerText(),/Real Trading|реальные сделки/i,
        "V116 explicitly prohibits automatic live trading");

      assert.match(await proof.innerText(),/2 799|2799/,
        "owner full-run evidence reads all historical observed marks");
      assert.match(await proof.innerText(),/64/,
        "owner evidence uses all closed fills beyond previous 60 cap");
      assert.equal(await proof.locator(".vc115-table tbody tr").count(),2,
        "first cursor page contains only server-supplied fills");
      await proof.getByRole("button",{name:"Загрузить более ранние сделки"}).click();
      await proof.locator(".vc115-table tbody tr").nth(2).waitFor({state:"visible",timeout:13000});
      assert.match(await proof.innerText(),/QA_OLDER_PAGE/,
        "second cursor page appends previously inaccessible history");
      await selectMemberSection("quant");
      const quant=page.locator("[data-v112-quant-lab]");
      await quant.waitFor({state:"visible"});
      assert.match(await quant.innerText(),/VP-01/,
        "Quant Lab includes actual public strategy hypotheses");
      assert.doesNotMatch(await quant.innerText(),/qa-paper-run/,
        "Quant Lab does not expose private run IDs");
      const publicProof=quant.locator("[data-v115-public-proof]");
      const publicRunButton=publicProof.getByRole("button",{name:/BTC \/ VETO_GUARDED/});
      await publicRunButton.waitFor({state:"visible",timeout:15000});
      assert.equal(await publicProof.getByRole("button",{name:/BTC \/ MOMENTUM/}).count(),0,
        "public evidence selector must not expose the private fixture");
      await publicRunButton.click();
      await publicProof.locator("[data-v115-paper-evidence] .vc115-metrics")
        .waitFor({state:"visible",timeout:15000});
      await publicProof.locator("[data-v117-audit] .vc117-metrics")
        .waitFor({state:"visible",timeout:13000});
      assert.match(await publicProof.locator("[data-v117-audit]").innerText(),
        /Цепочка доказательств V117/,
        "V117 public run history has an integrity receipt");
      await publicProof.locator("[data-v116-surveillance] .vc116-windows")
        .waitFor({state:"visible",timeout:12000});
      assert.match(await publicProof.innerText(),/Контроль стратегии/,
        "V116 runs for public observers without exposing private agent IDs");

      assert.match(await publicProof.innerText(),/Публичный исследовательский бот/,
        "public evidence is clearly distinguished from user-owned paper fills");
      assert.match(await publicProof.innerText(),/ЗАКРЫТ/,
        "full history never unlocks real money");
      await selectMemberSection("cloud");
      await page.locator("[data-v111-cloud-settings]").waitFor({state:"visible"});
      assert.match(await page.locator("[data-v111-cloud-settings]").innerText(),/Резервная копия настроек/,
        "cloud remains isolated preference backup");
      await selectMemberSection("watchlist");
      assert.match(await page.locator(".vc73-market-list").innerText(),/BTC/,
        "owner watchlist remains accessible after account redesign");
      const readOnlyRequests=[];
      await ctx.route("https://api.hyperliquid.xyz/info",async route=>{
        const request=route.request().postDataJSON();
        if(["clearinghouseState","frontendOpenOrders","userFills"].includes(request.type)){
          assert.equal(request.user,"0x"+"1".repeat(40),"only the synthetic public wallet may be queried");
          readOnlyRequests.push(request.type);
        }
        const body=request.type==="clearinghouseState"?
          {assetPositions:[],marginSummary:{accountValue:"100",totalNtlPos:"0",totalMarginUsed:"0"},withdrawable:"100"}:
          request.type==="frontendOpenOrders"?[]:
          request.type==="userFills"?[{coin:"BTC",side:"B",dir:"Open Long",px:"100",
            sz:"0.01",closedPnl:"0",fee:"0.02",time:captured,hash:"qa-fill"}]:null;
        await route.fulfill({status:body===null?400:200,contentType:"application/json",
          body:JSON.stringify(body)});
      });
      await selectMemberSection("exchange");
      const exchangeDisclosure=memberArea.locator("details.vc-ex-legacy-readonly");
      await exchangeDisclosure.waitFor({state:"visible",timeout:15000});
      const exchangeSummary=exchangeDisclosure.locator(":scope > summary");
      assert.equal(await exchangeSummary.count(),1);
      assert.match(await exchangeSummary.innerText(),/Hyperliquid Mainnet/);
      if(await exchangeDisclosure.getAttribute("open")===null)await exchangeSummary.click();
      assert.equal(await exchangeDisclosure.getAttribute("open"),"");
      const exchange=exchangeDisclosure.locator("[data-v112-exchange-readonly]");
      await exchange.waitFor({state:"visible",timeout:15000});
      assert.match(await exchange.innerText(),/READ ONLY/);
      await exchange.locator("#vc112-address").fill("0x"+"1".repeat(40));
      await exchange.getByRole("button",{name:"Подключить"}).click();
      await exchange.locator(".vc112-metrics").first().waitFor({state:"visible",timeout:12000});
      assert.match(await exchange.innerText(),/\$100\.00/,
        "readonly Hyperliquid connects with public address and displays observed balance");
      assert.deepEqual([...new Set(readOnlyRequests)].sort(),["clearinghouseState","frontendOpenOrders","userFills"].sort());
      console.log("@@V109_EXCHANGE PASS public address read-only portfolio and observed fixture balance");
      // V113 must render RESEARCH ONLY from completed Hyperliquid-like OHLCV.
      // The smoke fixture is deliberately isolated, never displayed as public results.
      await ctx.route("https://api.hyperliquid.xyz/info",async route=>{
        const req=route.request().postDataJSON();
        if(req.type==="fundingHistory"){
          const hour=3600000;
          const rows=Math.min(500,Math.floor((req.endTime-req.startTime)/hour)+1);
          return route.fulfill({status:200,contentType:"application/json",
            body:JSON.stringify(Array.from({length:rows},(_,i)=>({
              coin:req.coin,time:req.startTime+i*hour,
              fundingRate:"0.00003",premium:"0.00001",
            })))});
        }
        if(req.type!=="candleSnapshot"||req.req?.interval!=="4h")
          return route.fallback();
        const intervalMs=14400000;
        const lastOpen=Math.floor(req.req.endTime/intervalMs)*intervalMs;
        const bars=Array.from({length:480},(_,i)=>{
          const t=lastOpen-(479-i)*intervalMs;
          const open=100*(1+i*.0003),close=open*(1+.0001);
          return {t,T:t+intervalMs-1,s:req.req.coin,i:req.req.interval,
            o:String(open),h:String(close*1.002),l:String(open*.998),
            c:String(close),v:"100.5",n:100};
        });
        await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify(bars)});
      });
      await selectMemberSection("quant");
      const validation=page.locator("[data-v113-validation-engine]");
      await validation.waitFor({state:"visible"});
      assert.match(await validation.innerText(),/RESEARCH ONLY/);
      await validation.getByRole("button",{name:"Запустить проверку"}).click();
      await validation.locator(".vc113-results").waitFor({state:"visible",timeout:16000});
      assert.equal(await validation.locator(".vc113-result").count(),4,
        "V113 displays four model-based research rows, never production bot executions");
      assert.equal(await validation.locator(".vc113-folds > div").count(),12,
        "each of four research rules has three disjoint chronological test windows");
      assert.match(await validation.innerText(),/модельные допущения|условная ставка/i,
        "default funding must be clearly marked assumed, not observed");
      await validation.getByLabel("Источник funding").selectOption("historical");
      await validation.getByRole("button",{name:"Запустить проверку"}).click();
      await validation.locator(".vc113-results").waitFor({state:"visible",timeout:20000});
      assert.match(await validation.locator(".vc113-source").innerText(),
        /Наблюдённые почасовые ставки.*записей/i,
        "historical hourly venue funding receipt is distinct from flat assumption");
      assert.match(await validation.innerText(),/исторической цены оракула/i,
        "hourly funding rates are real, but settlement remains marked approximate");
      assert.equal(await validation.locator(".vc113-result").count(),4,
        "funding-aware historical research retains four gated strategies");
      assert.match(await quant.innerText(),/Историческая модель ≠ реальная Paper-стратегия/,
        "V114 presents server paper results without claiming historical equivalence");
      // V131: multiple owner runs on the SAME symbol are shown separately.
      // QA fixture injected only after other personal Journal acceptance checks.
      const qaBreakout={...qaRun,id:"qa-paper-run-breakout",
        strategy:"BREAKOUT",status:"PAUSED",equity:975,
        last_decision:"WAIT_ALT",last_reason:"QA_BREAKOUT_RESEARCH_WAIT"};
      await ctx.route(/\/rest\/v1\/rpc\/veto_chart_paper_dashboard(?:\?.*)?$/,route=>
        route.fulfill({status:200,headers:allowCors,contentType:"application/json",
          body:JSON.stringify({mode:"FORWARD_PAPER",runs:[qaRun,qaBreakout]})}));
      // V129: return to the exact verified BTC/4h fixture after the prior
      // funding-research test swapped Hyperliquid response handlers.
      // Otherwise the last research-only handler changes unrelated chart identity.
      await ctx.route("https://api.hyperliquid.xyz/info",route=>{
        let req;
        try{req=route.request().postDataJSON();}catch{
          return route.fulfill({status:400,body:"invalid QA request"});
        }
        if(req?.type==="candleSnapshot"&&req.req?.coin==="BTC"&&req.req?.interval==="4h")
          return route.fulfill({status:200,contentType:"application/json",body:raw});
        return route.fulfill({status:503,body:"QA fixture only covers BTC 4h"});
      });
      await page.goto(memberAddress+"/veto-charts/");
      try{
        await page.locator('svg.v10-chart').waitFor({state:"visible",timeout:16000});
      }catch(e){
        console.error("V129_CHART_ROUTE_DIAGNOSTIC",
          JSON.stringify({url:page.url(),body:(await page.locator("body").innerText()).slice(0,850),
          pageErrors:errors.slice(-5)}));
        throw e;
      }
      const ownerResearch=await openSecondaryResearch();
      const dock=ownerResearch.locator('[data-v129-paper-state="ready"]');
      await dock.waitFor({state:"visible",timeout:15000});
      assert.match(await dock.innerText(),/BTC · MOMENTUM/,
        "Paper Dock initially selects the current BTC market running strategy");
      const selector=dock.locator("[data-v131-paper-switcher]");
      assert.equal(await selector.locator("[data-v131-paper-run]").count(),2,
        "V131 presents exactly two personal BTC runs, excluding public observer");
      await selector.locator('[data-v131-paper-run="qa-paper-run-breakout"]').click();
      assert.match(await dock.innerText(),/BTC · BREAKOUT/,
        "V131 changes only the selected source-validated owner run");
      assert.match(await dock.locator("[data-v131-paper-reason]").innerText(),
        /QA_BREAKOUT_RESEARCH_WAIT/,
        "V131 displays the selected bot's actual recorded server reason");
      assert.match(await dock.innerText(),/PAUSED/,
        "V131 paused bot cannot claim a live heartbeat");
      assert.equal(await dock.getByRole("link",{name:/В кабинет|Command Center/})
        .getAttribute("href"),"/account/?view=bots&run=qa-paper-run-breakout",
        "V131 deep-link stays scoped to selected owner run");
      await selector.locator('[data-v131-paper-run="qa-paper-run"]').click();
      assert.equal(await selector.locator('[data-v131-paper-run="qa-paper-run"]')
        .getAttribute("aria-pressed"),"true",
        "V131 restores original owner selection with accessible pressed state");
      assert.match(await dock.innerText(),/WAITING FOR SERVER/,
        "old Paper heartbeat cannot be promoted to LIVE");
      assert.ok((await dock.innerText()).includes("$999.00"),
        "virtual equity comes from the owner server run");
      assert.doesNotMatch(await dock.innerText(),/VETO_GUARDED/,
        "public observer must never appear as owner Paper");
      assert.equal(await dock.getByRole("link",{name:/В кабинет|Command Center/})
        .getAttribute("href"),"/account/?view=bots&run=qa-paper-run",
        "one selected server owner run is deep-linked without trading permissions");
      await dock.getByRole("button",{name:/Открыть Paper|Paper details/}).click();
      const ownerOverlay=page.locator(".v74-at-overlay:not(.v75-embedded)");
      await ownerOverlay.waitFor({state:"visible",timeout:14000});
      await ownerOverlay.locator('.v75-select-run button[aria-pressed="true"]')
        .filter({hasText:"BTC / MOMENTUM"}).waitFor({state:"visible",timeout:15000});
      assert.match(await ownerOverlay.innerText(),/QA_WAIT/,
        "Dock selects exact personal Paper run without executing orders");
      await ownerOverlay.locator(".v74-at-dismiss").click();
      console.log("PASS V129 owner-only chart Paper Dock, stale-heartbeat and deep link (QA fixtures)");
      console.log("PASS V117 cryptographic chain receipt and disclosed limitation in mobile Paper views (QA fixtures)");
      console.log("PASS V116 monitoring fixed 24h windows, legacy provenance and auth-only research RPC (QA fixtures)");
      console.log("PASS V115 complete server history, cursor pagination and personal/public isolation (QA fixtures)");
      console.log("PASS V114 actual hourly funding modeled receipt and Paper proof desk (isolated fixtures)");
      console.log("PASS V112 authenticated dashboard, owner journal, Quant and readonly wallet (isolated QA)");
    }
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
  memberServer?.kill("SIGTERM");
  if(memberDir)rmSync(memberDir,{recursive:true,force:true});
}