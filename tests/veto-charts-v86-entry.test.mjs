import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {
  V86_ACCOUNT_PATH,V86_LANDING_PATH,V86_LOGIN_PATH,V86_REGISTER_PATH,
  V86_TERMINAL_PATH,v86LegacyChartDestination,v86PublicEmailReadiness,
} from "../src/domain/veto-charts-v86-entry.ts";
import {chartLinkForSavedMarket} from "../src/domain/veto-charts-v74-market-links.ts";

import {pilotHandoff,pilotSymbol} from "../src/domain/veto-ai-workspace.ts";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("V86 has one coherent landing/signup/login/chart navigation",()=>{
  assert.equal(V86_LANDING_PATH,"/");
  assert.equal(V86_TERMINAL_PATH,"/veto-charts");
  assert.equal(V86_REGISTER_PATH,"/register");
  assert.equal(V86_LOGIN_PATH,"/login");
  assert.equal(V86_ACCOUNT_PATH,"/account");
  const router=read("review/charts/main.tsx");
  assert.match(router,/path:"\/",component:VetoChartsHome/);
  assert.match(router,/path:\s*"\/veto-charts"/);
  assert.match(router,/path:"\/register"/);
  assert.match(router,/path:"\/login"/);
  assert.match(router,/path:"\/account"/);
  assert.match(router,/routeTree: root\.addChildren\(\[[^\]]*\baccount, register, login\b/,
    "existing account/auth routes must remain together even as public routes are added");
});

test("previous public chart deep-links do not get mistaken for the landing",()=>{
  assert.equal(v86LegacyChartDestination(""),null);
  assert.equal(v86LegacyChartDestination("?utm_source=example"),null);
  assert.equal(v86LegacyChartDestination("?market=BTC"),"/veto-charts?market=BTC");
  assert.equal(v86LegacyChartDestination("?market=ETH&perf=1"),"/veto-charts?market=ETH&perf=1");
  assert.equal(v86LegacyChartDestination("?perf=1&renderer=legacy"),"/veto-charts?perf=1&renderer=legacy");
  assert.equal(v86LegacyChartDestination("?next=https://evil.test"),null);
  assert.equal(v86LegacyChartDestination("?"+"x".repeat(2100)),null);
  assert.equal(chartLinkForSavedMarket("BTC"),"/veto-charts?market=BTC");
  assert.equal(chartLinkForSavedMarket("SOL"),"/veto-charts?market=SOL");
  const router=read("review/charts/main.tsx");
  assert.match(router,/window\.location\.replace\(destination\+window\.location\.hash\)/);
  assert.match(router,/v86LegacyChartDestination\(window\.location\.search\)/);
});

test("landing provides truthful product features and working signup/chart CTAs",()=>{

  const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
  const motion=read("src/components/charts/veto-charts-v87-motion-chart.tsx");
  const footer=read("src/components/charts/veto-charts-public-footer.tsx");
  const archivedChart=read("src/components/charts/veto-landing-chart-explorer.tsx");
  const genesisEvidence=read("src/components/charts/genesis/veto-genesis-evidence.tsx");
  const genesisHero=read("src/components/charts/genesis/veto-genesis-hero.tsx");
  assert.match(landing,/data-v86-landing="true"/);
  assert.match(landing,/const account = signedIn \? "\/account" : existingUserOnly \? "\/login" : "\/register"/);
  assert.match(landing,/<VetoLandingChartExplorer ru=\{ru\}\/>/);
  assert.match(archivedChart,/<VetoV87MotionChart[^>]*snapshot=\{LANDING_BTC_ARCHIVE\}[^>]*landingFilm/);
  assert.match(genesisEvidence,/<VetoV87MotionChart[^>]*snapshot=\{snapshot\}[^>]*guided/);
  assert.match(genesisEvidence,/LANDING_BTC_WAIT_CASE/);
  assert.match(genesisHero,/href=\{account\}/);
  assert.match(landing,/href=\{local\("\/veto-charts"\)\}/);
  assert.match(landing,/href=\{account\}/);
  assert.match(motion,/NORMALIZED DATA/);
  assert.match(footer,/"\/privacy"/);
  assert.match(footer,/"\/risk-disclosure"/);
  assert.doesNotMatch(landing,/guaranteed profit|100% profit|100% win|guaranteed returns/i);
});

test("signup entry defaults to registration, login direct route defaults to login",()=>{
  const account=read("src/components/charts/veto-charts-account.tsx");
  const chart=read("src/components/charts/veto-charts-experience.tsx");
  assert.match(account,/initialMode="register"/);
  assert.match(account,/useState<Mode>\(existingUserOnly\?"login":initialMode\)/);
  assert.match(account,/v86PublicEmailReadiness\(/);
  assert.match(account,/emailPublicReady\s*\? auth\.emailTrust : auth\.spamHint/);
  assert.match(read("src/lib/veto-account-auth-copy.ts"), /spamHint: "[^"]*spam/i);
  assert.match(account,/email address not authorized/i);
  assert.match(account,/email:emailValue,options:\{/);
  assert.match(account,/shouldCreateUser:!existingUserOnly&&mode==="register"/);
  assert.match(account,/emailRedirectTo:new URL\(safeAuthReturn\(window\.location\.pathname,window\.location\.search\),window\.location\.origin\)\.toString\(\)/,
    "OTP callback preserves only allowlisted account/billing return destinations");
  assert.match(account,/<Link to="\/veto-charts" className="vc73-primary"/);
  assert.match(chart,/className="v18-signin vc86-terminal-signup"/);
  assert.match(chart,/to=\{memberSignedIn\?"\/account":existingUserOnly\?"\/login":"\/register"\} data-v73-account-link/,
    "terminal CTA must not offer self-signup in existing-user-only QA mode");
  assert.match(chart,/standaloneReview/);
});

test("SMTP readiness flag does not create a fake success state",()=>{
  assert.equal(v86PublicEmailReadiness(undefined),false);
  assert.equal(v86PublicEmailReadiness(""),false);
  assert.equal(v86PublicEmailReadiness("false"),false);
  assert.equal(v86PublicEmailReadiness("TRUE"),false);
  assert.equal(v86PublicEmailReadiness("true"),true);
  const account=read("src/components/charts/veto-charts-account.tsx");
  assert.match(account,/client\.auth\.signInWithOtp/);
  assert.match(account,/client\.auth\.verifyOtp/);
  assert.doesNotMatch(account,/signUp\(\{/);
});

test("V86 mobile stylesheet restores the hidden account action",()=>{
  const css=read("src/components/charts/veto-charts-v86-entry.css");
  const chart=read("src/components/charts/veto-charts-experience.tsx");
  assert.match(css,/@media\(max-width:900px\)/);
  assert.match(css,/\.vc86-terminal-signup\{\s*display:inline-flex!important/);
  assert.match(css,/\.vc86-signup-mobile\{display:inline\}/);
  assert.match(css,/\.vc86-email-beta-note/);
  assert.match(chart,/import "\.\/veto-charts-v86-entry\.css";/);
  assert.doesNotMatch(css,/service_role|SUPABASE_SERVICE_ROLE_KEY/);
});

test("Genesis AI replay is explicit about archive, runtime and credit boundaries",()=>{
  const scene=read("src/components/charts/genesis/veto-genesis-scenes.tsx");
  const route=read("src/routes/veto-ai.tsx");
  const css=read("src/components/charts/genesis/veto-genesis.css");
  assert.match(scene,/Archived dialogue · not live/);
  assert.match(scene,/Answers are scripted and data is archived; no AI requests or credits are used/);
  assert.match(scene,/await import\("@\/domain\/veto-landing-btc-archive"\)/);
  assert.match(scene,/const bar = episode\?\.closes\[step\]/);
  assert.match(scene,/selectStep\(step === 0 \? 1 : 2\)/);
  assert.match(scene,/else \{ selectStep\(0\)/);
  assert.match(scene,/setLoad\("unavailable"\)/);
  assert.match(scene,/aria-live="polite" aria-atomic="true"/);
  assert.match(scene,/\/veto-ai\?symbol=BTC/);
  assert.match(route,/symbol:pilotHandoff\(search\["symbol"\]\)/);
  assert.match(route,/if\(symbol==="unsupported"\)return <UnsupportedPilotHandoff ru=\{ru\}\/>;\s*const asset=pilotSymbol\(symbol\);/);
  assert.match(route,/<VetoAiDialogue key=\{asset\} ru=\{ru\} initialAsset=\{asset\}/);
  assert.doesNotMatch(scene,/\/veto-ai\?symbol=BTC&interval=/);
  const evidence=read("src/components/charts/genesis/veto-genesis-evidence.tsx");
  assert.match(evidence,/chartLinkForHistoricalCandle/);
  assert.match(evidence,/onPinnedCandle=/);
  assert.match(scene,/href="#capabilities"/);
  assert.match(scene,/genesis_ai_replay_start/);
  assert.match(css,/\.genesis-replay-facts/);
  assert.match(css,/\.genesis-ai-replay button:disabled/);
});

test("shared Genesis evidence carries an explicit EN or RU locale",()=>{
  const scene=read("src/components/charts/genesis/veto-genesis-scenes.tsx");
  const crawler=read("src/lib/veto-charts-crawler.server.ts");
  assert.match(scene,/&lang=\$\{ru \? "ru" : "en"\}#capabilities/);
  assert.match(crawler,/const preserveCaseLocale = path === "\/" && sharedCase.length === 1/);
  assert.match(crawler,/const explicitEnglish = !preserveCaseLocale/);
});

test("Genesis III keeps the chart first at unfolded phone and tablet widths",()=>{
  const css=read("src/components/charts/genesis/veto-genesis.css");
  const patch=css.split("/* Genesis III — chart-first composition")[1];
  assert.ok(patch);
  assert.match(patch,/@media \(max-width: 920px\)\s*\{[\s\S]*?\.genesis-evidence-grid\s*\{\s*grid-template-columns: minmax\(0,1fr\);/);
  assert.match(patch,/\.genesis-analysis\s*\{\s*border-inline-start: 0;\s*border-top: 1px solid var\(--genesis-edge\);/);
  assert.match(patch,/\.genesis-evidence \.genesis-shell\s*\{\s*width: calc\(100% - clamp\(1rem,4vw,2\.5rem\)\);/);
  assert.match(patch,/\.genesis-closes button:focus-visible\s*\{[\s\S]*?outline-offset: -3px;/);
});

test("Genesis III dialogue preserves the selected chart close and shows the evidence progression",()=>{
  const scene=read("src/components/charts/genesis/veto-genesis-scenes.tsx");
  const css=read("src/components/charts/genesis/veto-genesis.css");
  const begin=scene.slice(scene.indexOf("async function beginReplay()"),scene.indexOf("const questions"));
  assert.match(begin,/setLoad\("ready"\)/);
  assert.doesNotMatch(begin,/selectStep\(/);
  assert.match(scene,/const distance = episode && bar \? bar\.close - episode\.support\.price : null/);
  assert.match(scene,/aria-current=\{load === "ready" && index === step \? "step" : undefined\}/);
  assert.match(scene,/className="genesis-replay-verdict"><strong>WAIT<\/strong>/);
  assert.match(scene,/step > 0 && step < 2/);
  assert.match(css,/\.genesis-helix \.hkg-scenarios button \{ min-height: 44px; \}/);
  assert.match(css,/\.genesis-replay-distance \{ grid-column: 1 \/ -1; \}/);
});

test("Genesis III research shows source-backed metrics and transparent hypothetical allocation",()=>{
  const research=read("src/components/charts/genesis/veto-genesis-research.tsx");
  const scene=read("src/components/charts/genesis/veto-genesis-scenes.tsx");
  const css=read("src/components/charts/genesis/veto-genesis.css");
  assert.match(research,/extendedFinancialRatios\(annual\)\.grossMargin/);
  assert.match(research,/if \(margin !== null\) readings\.push/);
  assert.match(research,/scenario\.proposed\.pnl - scenario\.base\.pnl/);
  assert.match(research,/allocation\.stressedTotal/);
  assert.match(research,/No figures have been substituted/);
  assert.match(research,/https:\/\/www\.sec\.gov\/edgar\/browse\/\?CIK=/);
  assert.match(scene,/genesis-method-rail/);
  assert.match(scene,/not a runtime status of private research modules/);
  assert.match(css,/\.genesis-method-rail \{\s*grid-template-columns: repeat\(4,minmax\(0,1fr\)\)/);
});

test("Genesis III shares the evidence timeline and keeps membership claims bounded",()=>{
  const allScenes=read("src/components/charts/genesis/veto-genesis-scenes.tsx");
  const scene=allScenes.slice(allScenes.indexOf("export function VetoGenesisLiving"),allScenes.indexOf("export function VetoGenesisTechnology"));
  const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
  const css=read("src/components/charts/genesis/veto-genesis.css");
  const catalogue=read("src/domain/veto-charts-commerce.ts");
  assert.match(scene,/LANDING_BTC_WAIT_CASE/);
  assert.match(scene,/index <= step \? format\.format\(bar\.close\)/);
  assert.match(scene,/selectStep\(index as GenesisClose\)/);
  assert.match(scene,/not a saved account record or a live alert/);
  assert.match(scene,/href="#capabilities"/);
  assert.match(landing,/<VetoGenesisLiving ru=\{ru\} onNavigate=\{track\} step=\{close\} selectStep=\{selectClose\}\/>/);
  assert.match(landing,/chartsPriceUsd\(plan\.id, "monthly"\)/);
  assert.match(landing,/Check feature and payment availability before subscribing/);
  assert.match(catalogue,/PRO: \{\s*monthlyUsd: 49/);
  assert.match(css,/\.genesis-memory-timeline button\[aria-pressed="true"\]/);
});

test("Genesis III mobile continuity preserves the selected case and locale without native-release claims",()=>{
  const scenes=read("src/components/charts/genesis/veto-genesis-scenes.tsx");
  const scene=scenes.slice(scenes.indexOf("export function VetoGenesisMobile"),scenes.indexOf("export function VetoGenesisTechnology"));
  const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
  const nav=read("src/components/charts/veto-charts-global-nav.tsx");
  const css=read("src/components/charts/genesis/veto-genesis.css");
  assert.match(scene,/\/\?case=\$\{step\}&lang=\$\{ru \? "ru" : "en"\}#capabilities/);
  assert.match(scene,/await navigator\.share\(\{ title: "VETO Intelligence", url \}\)/);
  assert.match(scene,/error\.name === "AbortError"/);
  assert.match(scene,/await navigator\.clipboard\.writeText\(url\)/);
  assert.match(scene,/kind: "manual"/);
  assert.match(scene,/signed-in synchronization require separate verification/);
  assert.match(landing,/<VetoGenesisMobile ru=\{ru\} onNavigate=\{track\} step=\{close\}\/>/);
  assert.match(nav,/url\.pathname \+ url\.search \+ url\.hash/);
  assert.match(nav,/getElementById\(id!\)\?\.scrollIntoView/);
  assert.match(css,/\.genesis-mobile-grid \{ grid-template-columns: minmax\(0,1fr\); \}/);
});


test("Genesis AI handoff preserves the BTC archive link and rejects unsupported markets",()=>{
  const scene=read("src/components/charts/genesis/veto-genesis-scenes.tsx");
  const expression=scene.match(/const aiHref = ([^;\n]+);/)?.[1];
  assert.ok(expression);
  const href=new Function("ru","return "+expression);
  for(const ru of [false,true]){
    assert.equal(href(ru),ru?"/veto-ai?symbol=BTC&lang=ru":"/veto-ai?symbol=BTC");
    const symbol=href(ru).match(/[?&]symbol=([^&]+)/)?.[1];
    assert.equal(pilotSymbol(pilotHandoff(symbol)),"BTCUSDT");
  }
  for(const [alias,normalized,asset] of [["BTC","BTC","BTCUSDT"],["BTCUSDT","BTC","BTCUSDT"],["ETH","ETH","ETHUSDT"],["ETHUSDT","ETH","ETHUSDT"],["SOL","SOL","SOLUSDT"],["SOLUSDT","SOL","SOLUSDT"]]){
    assert.equal(pilotHandoff(alias),normalized);
    assert.equal(pilotSymbol(normalized),asset);
  }
  for(const value of [null,"","btc","DOGE","BTC,ETH",["BTC"],{},"https://example.invalid"]){
    assert.equal(pilotHandoff(value),"unsupported");
  }
  assert.equal(pilotHandoff(undefined),undefined);
  assert.equal(pilotSymbol(undefined),"BTCUSDT");
});
