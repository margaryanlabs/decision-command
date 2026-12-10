import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";

const read = path => readFileSync(new URL("../"+path, import.meta.url),"utf8");
const scripts = JSON.parse(read("package.json")).scripts;

test("V66 isolated preview preserves all TS/security/source/unit gates",()=>{
  const preview = scripts["build:charts-render"];
  for(const mandatory of [
    "npm run typecheck:charts",
    "npm run test:auto-charts",
    "npm run test:charts-security",
    "npm run test:charts-touch-v52",
    "npm run test:charts-clarity-v58",
    "npm run test:charts-focus-v63",
    "npm run test:charts-mobile-flow-v64",
    "npm run test:charts-touch-lens-v65",
    "npm run test:charts-preview-release-v66",
    "npm run typecheck",
    "npm run audit:charts:report",
    "npm run build:charts-review",
    "npm run test:charts-bundle-v48",
    "node scripts/prepare-charts-render-preview.mjs",
    "node scripts/charts-browser-qa-probe.mjs",
  ]) assert.ok(preview.includes(mandatory), "Missing review gate: "+mandatory);
  assert.ok(preview.endsWith("node scripts/charts-browser-qa-probe.mjs"),
    "Vercel's static review must finish with explicit browser availability receipt");
  assert.doesNotMatch(preview, /npm run test:charts-[a-z-]*browser/,
    "Vercel must not execute Chromium without Linux shared libraries");
  const config=JSON.parse(read("vercel.json"));
  assert.equal(config.buildCommand,"npm run build:charts-render");
  assert.equal(config.outputDirectory,"dist/charts-review");
});

test("V66 real Chromium suite stays mandatory for production releases",()=>{
  const prod = scripts["qa:charts:production"];
  const review = scripts["qa:charts:review-browser"];
  for(const name of [
    "test:charts-v11-browser", "test:charts-touch-browser-v52",
    "test:charts-clarity-browser-v58", "test:charts-market-map-browser-v59",
    "test:charts-display-browser-v60", "test:charts-focus-browser-v63",
    "test:charts-mobile-flow-browser-v64", "test:charts-touch-lens-browser-v65",
    "test:charts-institutional-browser",
  ]){
    assert.match(prod, new RegExp("npm run "+name+"(?: &&|$)"));
    assert.match(review, new RegExp("npm run "+name+"(?: &&|$)"));
  }
  assert.match(prod,/npm run audit:charts:gate/);
  assert.match(prod,/npm run test:charts-preview-release-v66/);
});

test("V66 fail-closed QA receipt never certifies a preview as production-ready",()=>{
  const probe = read("scripts/charts-browser-qa-probe.mjs");
  assert.match(probe,/productionQa: "NOT_CERTIFIED"/);
  assert.match(probe,/buildStage: "STATIC_PREVIEW_BUILT"/);
  assert.match(probe,/VERCEL_GIT_COMMIT_SHA/);
  assert.match(probe,/CHROMIUM_SYSTEM_LIBRARY_MISSING/);
  assert.match(probe,/qa-status.json/);
  assert.match(probe,/@@CHARTS_BROWSER_VERDICT/);
});

test("V66 strict Linux browser workflow runs for stacked chart PR branches",()=>{
  const workflow=read(".github/workflows/veto-charts-release-qa.yml");
  assert.match(workflow, /feature\/veto-charts-\*/);
  assert.match(workflow,/runs-on: ubuntu-24\.04/);
  assert.match(workflow,/playwright install --with-deps chromium/);
  assert.match(workflow,/npm run qa:charts:production/);
  assert.doesNotMatch(workflow,/continue-on-error:\s*true/);
});

import "./charts-browser-host-policy.test.mjs";

test("V66 workstation browser preflight must pass before the real-market browser gate",()=>{
  assert.equal(scripts["postbuild:charts-review"],"node scripts/charts-browser-host-preflight.mjs && VETO_REAL_MARKET_QA=1 node tests/veto-chart-workstation-browser.mjs");
  const preflight=read("scripts/charts-browser-host-preflight.mjs");
  assert.match(preflight,/requireSuccess\("CHROMIUM_HOST_PREFLIGHT_FAILED",check\)/);
  assert.match(preflight,/await browser\.close\(\)/);
});

test("V109 landing archive disclosure is visible and smoke diagnostics retain the failure origin",()=>{
 const explorer=read("src/components/charts/veto-landing-chart-explorer.tsx");
 const browser=read("tests/veto-charts-v109-release-browser.mjs");
 const probe=read("scripts/charts-browser-qa-probe.mjs");
 assert.match(explorer,/data-landing-archive-disclosure/);
 assert.match(explorer,/Recorded evidence · not live quotes/);
 assert.match(explorer,/Проверенные исторические данные · не текущие котировки/);
 assert.ok(browser.includes('[data-landing-chart-source="archive"] [data-landing-archive-disclosure]'));
 assert.ok(browser.includes('await archive.waitFor({state:"visible"'));
 assert.ok(browser.includes('filter({hasText:/ILLUSTRATIVE/})'));
 assert.ok(probe.includes("outputHead: outputs.slice(0, 1800)"));
 assert.ok(probe.includes("failureFrame:"));
 assert.ok(probe.includes('if (verdict !== "PASS")'));
});

test("V109 exercises current professional Paper workspace without the removed legacy CTA",()=>{
  const smoke=read("tests/veto-charts-v109-release-browser.mjs");
  const shell=read("src/components/charts/veto-charts-experience.tsx");
  const paper=read("src/components/charts/veto-auto-paper-live.tsx");
  assert.ok(shell.includes('className="vcd-paper-workspace"'));
  assert.ok(shell.includes('data-v74-native-host'));
  assert.ok(shell.includes('className="vcd-desktop-toggle"'));
  assert.ok(shell.includes('className="vcd-mobile-dock"'));
  assert.ok(paper.includes('VIRTUAL · PAPER ONLY'));
  assert.ok(paper.includes(' · no live orders'));
  assert.ok(smoke.includes('/veto-charts/?professional=1'));
  assert.ok(smoke.includes('getByRole("button",{name:"Paper Bot",exact:true})'));
  assert.ok(smoke.includes('locator("[data-v74-native-host]").waitFor({state:"detached"})'));
  assert.doesNotMatch(smoke,/\[data-v74-auto-trade-entry\]/);
});

test("archive provenance remains visible at 390px and below",()=>{
  const css=read("src/components/charts/veto-landing-film-v2.css");
  const browser=read("tests/veto-charts-v109-release-browser.mjs");
  assert.doesNotMatch(css,/\.vl-film-caption span\s*\{\s*display:\s*none/);
  assert.match(css,/@media \(max-width: 390px\)[\s\S]*?\.vl-film-caption \[data-landing-archive-disclosure\]\s*\{\s*display: block;/);
  assert.match(css,/overflow-wrap: anywhere/);
  assert.ok(browser.includes('await archive.waitFor({state:"visible"'));
  assert.ok(browser.includes("archive.boundingBox()"));
});

test("legacy mobile More exposes the same persisted theme control without restoring a crowded header",()=>{
 const shell=read("src/components/charts/veto-charts-experience.tsx");
 const smoke=read("tests/veto-charts-v109-release-browser.mjs");
 assert.ok(shell.includes('!designActive&&<button type="button" data-vcd-mobile-theme={terminalTheme}'));
 assert.ok(shell.includes('chooseTerminalTheme(terminalTheme==="dark"?"light":"dark");setMoreOpen(false)'));
 assert.ok(shell.includes('setVetoAppearancePreference(value)'));
 assert.ok(shell.includes('aria-label={terminalTheme==="dark"?labels.switchLight:labels.switchDark}'));
 assert.ok(smoke.includes('if(await theme.isVisible())await theme.click()'));
 assert.ok(smoke.includes('#v64-mobile-more [data-vcd-mobile-theme]'));
 assert.ok(smoke.includes('mobile theme survives reload'));
 assert.ok(smoke.includes('changing theme cannot mutate the source data'));
});

test("V109 selects the direct Paper Workspace disclosure rather than nested HELIX summary",()=>{
 const browser=read("tests/veto-charts-v109-release-browser.mjs");
 const shell=read("src/components/charts/veto-charts-experience.tsx");
 assert.ok(shell.includes('className="vcd-paper-workspace"'));
 assert.ok(shell.includes('<summary>{labels.paperWorkspace}</summary>'));
 assert.ok(shell.includes('{helixJournal}</details>'));
 assert.ok(browser.includes('paperWorkspace.locator(":scope > summary")'));
 assert.ok(browser.includes('await paperSummary.count(),1'));
 assert.ok(browser.includes('await paperWorkspace.getAttribute("open"),""'));
 assert.ok(browser.includes('getByRole("button",{name:"Paper Bot",exact:true})'));
});

test("V109 uses coherent account locale and current OTP translations",()=>{
 const browser=read("tests/veto-charts-v109-release-browser.mjs");
 const shell=read("src/lib/veto-account-shell-copy.ts");
 const auth=read("src/lib/veto-account-auth-copy.ts");
 assert.ok(browser.includes('const accountLocale=width===390?"ru":"en"'));
 assert.ok(browser.includes('accountRoute?accountLocale:"en"'));
 assert.ok(shell.includes('register: "Register"'));
 assert.ok(shell.includes('register: "Регистрация"'));
 assert.ok(auth.includes('verifyCode: "Verify entered code"'));
 assert.ok(auth.includes('verifyCode: "Подтвердить введённый код"'));
 assert.ok(browser.includes('name:authLabels.verifyCode,exact:true'));
 assert.ok(browser.includes('await resendCooldown.isDisabled(),true'));
 assert.ok(browser.includes('assert.equal(otpRequests,1'));
});

test("V109 multi-owner Paper fixture matches the strict private RPC envelope",()=>{
 const smoke=read("tests/veto-charts-v109-release-browser.mjs");
 const transport=read("src/domain/veto-charts-paper-transport.ts");
 const dock=read("src/domain/veto-charts-v129-paper-dock.ts");
 assert.ok(smoke.includes('{mode:"FORWARD_PAPER",runs:[qaRun,qaBreakout]}'));
 assert.ok(smoke.includes('{mode:"FORWARD_PAPER",runs:[qaRun,qaPublic]}'));
 assert.ok(smoke.includes('privatePaperResponse="mixed"'));
 assert.ok(smoke.includes('JSON.stringify({runs:[qaPublic]})'));
 assert.ok(smoke.includes('data-v131-paper-run="qa-paper-run-breakout"'));
 assert.ok(smoke.includes('public observer must never appear as owner Paper'));
 assert.ok(transport.includes('kind==="private"?v["mode"]==="FORWARD_PAPER"'));
 assert.ok(dock.includes('["public_observer"]===false'));
});

test("V109 opens real secondary research before decision and owner Paper checks",()=>{
 const smoke=read("tests/veto-charts-v109-release-browser.mjs");
 const shell=read("src/components/charts/veto-charts-experience.tsx");
 assert.ok(shell.includes('className="v137-secondary-research" data-v137-secondary-research'));
 assert.ok(shell.includes('<VetoChartsV125DecisionSurface'));
 assert.ok(shell.includes('<VetoChartsV129PaperDock'));
 assert.ok(smoke.includes('research.locator(":scope > summary")'));
 assert.ok(smoke.includes('await research.getAttribute("open"),""'));
 assert.ok(smoke.includes('research.locator("[data-v125-decision-surface]")'));
 assert.ok(smoke.includes('await surface.getAttribute("data-v125-decision-surface"),"READY"'));
 assert.ok(smoke.includes('ownerResearch.locator(\'[data-v129-paper-state="ready"]\')'));
 assert.ok(smoke.includes('await radar.getAttribute("data-v126-radar"),"UNAVAILABLE"'));
});

test("V109 isolated member fixture cannot weaken production identity or publish synthetic credentials",()=>{
 const smoke=read("tests/veto-charts-v109-release-browser.mjs");
 const origin=read("src/domain/veto-charts-public-origin.ts");
 assert.ok(smoke.includes('mkdtempSync(join(tmpdir(),"veto-v109-member-"))'));
 assert.ok(smoke.includes('"--outDir",memberDir'));
 assert.ok(smoke.includes('VITE_VETO_CHARTS_ISOLATED_QA_IDENTITY:"true"'));
 assert.ok(smoke.includes('sb_publishable_V109_FIXTURE_NOT_A_REAL_KEY'));
 assert.ok(smoke.includes('await ctx.route("**/*",route=>route.abort("blockedbyclient"))'));
 assert.ok(smoke.includes('await ctx.routeWebSocket("**/*",socket=>socket.close())'));
 assert.ok(smoke.includes('fetch(memberLocal+requested.pathname+requested.search,{redirect:"manual"})'));
 assert.ok(smoke.includes('const memberAddress=width===390?memberSite:address'));
 assert.ok(smoke.includes('sb-gwkuwnjwlquolcnwlxug-auth-token'));
 assert.ok(smoke.includes('rmSync(memberDir,{recursive:true,force:true})'));
 assert.ok(origin.includes('if (pageOrigin !== VETO_CHARTS_QA_SITE) return null'));
 assert.ok(smoke.includes('memberAddress+"/account"'));
});

test("V109 uses owner-scoped Today resume and actual mobile member disclosure",()=>{
 const smoke=read("tests/veto-charts-v109-release-browser.mjs");
 const account=read("src/components/charts/veto-charts-account.tsx");
 assert.ok(smoke.includes('"veto:today:resume:v1:"+fakeUser.id'));
 assert.ok(smoke.includes("another owner's shortcut never appears"));
 assert.ok(smoke.includes('target.searchParams.get("market"),"BTC"'));
 assert.ok(smoke.includes('target.searchParams.get("interval"),"4h"'));
 assert.ok(account.includes('data-pcc-mobile-nav={id}'));
 assert.ok(smoke.includes('memberPicker.locator(":scope > summary")'));
 assert.ok(smoke.includes('await memberPicker.getAttribute("open"),null'));
 assert.doesNotMatch(smoke,/\.vi-member-select select/);
});

test("V109 verifies owner-scoped Watch archive without importing legacy or corrupt bytes",()=>{
 const smoke=read("tests/veto-charts-v109-release-browser.mjs");
 const archive=read("src/domain/veto-watch-archive.ts");
 const copy=read("src/lib/veto-watch-center-copy.ts");
 assert.ok(archive.includes('VETO_WATCH_STORAGE_KEY+":v2:account:"+encodeURIComponent(owner)'));
 assert.ok(smoke.includes('"veto-charts-scenario-watches-v1:v2:account:"+encodeURIComponent(fakeUserId)'));
 assert.ok(smoke.includes("legacy and other-owner watches are excluded"));
 assert.ok(smoke.includes('watchLink.searchParams.get("lang"),"ru"'));
 assert.ok(smoke.includes('window.localStorage.setItem(key,"{BROKEN")'));
 assert.ok(smoke.includes("read-only recovery leaves other archives unchanged"));
 assert.ok(copy.includes("separated by account in this browser, not encrypted or synchronized"));
 assert.ok(copy.includes("разделены по аккаунтам в этом браузере, но не зашифрованы"));
 assert.doesNotMatch(copy,/Local records are not tied to your account|Локальные записи не привязаны к вашему аккаунту/);
});

test("V109 verifies actual owner heartbeat state and localized stale disclosure",()=>{
 const smoke=read("tests/veto-charts-v109-release-browser.mjs");
 const pulse=read("src/components/charts/veto-charts-paper-pulse.tsx");
 const validator=read("src/domain/veto-paper-surveillance-windows.ts");
 assert.ok(smoke.includes('pulseStats.nth(1).locator("strong").innerText(),"0"'));
 assert.ok(smoke.includes('pulseStats.nth(2).locator("strong").innerText(),"1"'));
 assert.ok(smoke.includes('botPreview.getAttribute("data-v128-bot-status"),"not-live"'));
 assert.ok(smoke.includes('data-v175-paper-snapshot="historical"'));
 assert.ok(pulse.includes("ОЖИДАЮТ ОБНОВЛЕНИЯ"));
 assert.ok(pulse.includes("ОЖИДАНИЕ СЕРВЕРА"));
 assert.doesNotMatch(validator,/\b(?:value|w)\.[A-Za-z_]/);
});

test("hosted browser probe emits failure and progress as separate bounded log events",()=>{
 const probe=read("scripts/charts-browser-qa-probe.mjs");
 const helper=probe.slice(probe.indexOf("function logBrowserDiagnostics("),probe.indexOf("\nfunction call("));
 const outputs='@@V109_MEMBER PASS profile\nPASS Account/Paper responsive geometry 320px: {"width":320}\n'+
   'x'.repeat(2800)+'\nAssertionError [ERR_ASSERTION]: exact later blocker\n'+
   '    at file:///vercel/build/tests/veto-charts-v109-release-browser.mjs:725:5\n'+
   'z'.repeat(1500);
 const records=[];
 const execute=new Function("console",helper+";return logBrowserDiagnostics;")({log:line=>records.push(line)});
 execute("TEST",{status:1,error:null,elapsedSeconds:31,failureFrame:"at fixture.mjs:725:5"},outputs);
 assert.ok(records[0].startsWith("@@CHARTS_BROWSER_TEST_SUMMARY "));
 const summary=JSON.parse(records[0].split("_SUMMARY ")[1]);
 assert.equal(summary.failureLine,"AssertionError [ERR_ASSERTION]: exact later blocker");
 assert.equal(summary.failureFrame,"at fixture.mjs:725:5");
 assert.equal(summary.lastMilestone,"PASS Account/Paper responsive geometry 320px");
 assert.equal(records.filter(x=>x.startsWith("@@CHARTS_BROWSER_MILESTONE ")).length,2);
 assert.ok(records.every(x=>x.length<2000));
 const tail=records.filter(x=>x.startsWith("@@CHARTS_BROWSER_FAILURE_TAIL ")).map(x=>JSON.parse(x.split("_TAIL ")[1]).text).join("");
 assert.equal(tail,outputs.slice(-4200));
});

test("V109 opens the real read-only Hyperliquid disclosure and checks only public wallet reads",()=>{
 const smoke=read("tests/veto-charts-v109-release-browser.mjs");
 const account=read("src/components/charts/veto-charts-account.tsx");
 assert.ok(account.includes('className="vc-ex-legacy-readonly" open={legacyExchangeOpen}'));
 assert.ok(account.includes('{legacyExchangeOpen&&<VetoChartsExchangeReadOnly/>}'));
 assert.ok(smoke.includes('exchangeDisclosure.locator(":scope > summary")'));
 assert.ok(smoke.includes('await exchangeDisclosure.getAttribute("open"),""'));
 assert.ok(smoke.includes('exchangeDisclosure.locator("[data-v112-exchange-readonly]")'));
 assert.ok(smoke.includes('assert.equal(request.user,"0x"+"1".repeat(40)'));
 assert.ok(smoke.includes('new Set(readOnlyRequests)'));
 assert.ok(smoke.includes('@@V109_EXCHANGE PASS'));
});
