import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {
  V86_ACCOUNT_PATH,V86_LANDING_PATH,V86_LOGIN_PATH,V86_REGISTER_PATH,
  V86_TERMINAL_PATH,v86LegacyChartDestination,v86PublicEmailReadiness,
} from "../src/domain/veto-charts-v86-entry.ts";
import {chartLinkForSavedMarket} from "../src/domain/veto-charts-v74-market-links.ts";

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
  assert.match(landing,/data-v86-landing="true"/);
  assert.match(landing,/const account = signedIn \? "\/account" : existingUserOnly \? "\/login" : "\/register"/);
  assert.match(landing,/<VetoLandingChartExplorer ru=\{ru\}\/>/);
  const explorer=read("src/components/charts/veto-landing-chart-explorer.tsx");
  assert.match(explorer,/data-landing-chart-source="archive"/);
  assert.match(explorer,/\{LANDING_BTC_ARCHIVE\s*\? <VetoV87MotionChart ru=\{ru\} snapshot=\{LANDING_BTC_ARCHIVE\}/);
  assert.match(explorer,/mode="pro" terminalHref=\{terminal\} landingFilm/);
  assert.match(explorer,/Verified historical data is unavailable/);
  assert.match(explorer,/data-landing-archive-disclosure/);
  assert.match(explorer,/Recorded evidence · not live quotes\. No invented trading signals\./);
  assert.match(explorer,/Проверенные исторические данные · не текущие котировки\. Никаких придуманных сигналов\./);
  assert.match(read("src/domain/veto-landing-btc-archive.ts"),/prepareLandingSnapshot\("BTC", "4H", archive\.rows, archive\.observedAt, "archive"\)/);
  assert.match(landing,/\{showGenesis\?<><VetoGenesisHero ru=\{ru\} account=\{local\(account\)\}/);
  assert.match(read("src/components/charts/genesis/veto-genesis-hero.tsx"),/href=\{account\}/);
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
  assert.match(account,/const auth=ACCOUNT_AUTH_COPY\[locale\]/);
  assert.match(account,/\{emailPublicReady \? auth\.emailTrust : auth\.spamHint\}/);
  const copy=read("src/lib/veto-account-auth-copy.ts");
  assert.match(copy,/emailTrust: "Подтверждение email по одноразовой ссылке или коду\."/);
  assert.match(copy,/spamHint: "If the email has not arrived, check your spam folder\."/);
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


test("V86 public and existing-user-only account CTA agree with OTP creation restrictions",()=>{
  const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
  const account=read("src/components/charts/veto-charts-account.tsx");
  const link=landing.match(/const account = ([^\n;]+);/)?.[1];
  const create=account.match(/shouldCreateUser:([^,\n]+),/)?.[1];
  assert.ok(link&&create);
  const route=new Function("signedIn","existingUserOnly","return "+link);
  const canCreate=new Function("existingUserOnly","mode","return "+create);
  for(const signedIn of [false,true])for(const existing of [false,true]){
    assert.equal(route(signedIn,existing),signedIn?"/account":existing?"/login":"/register");
    for(const mode of ["register","login"])assert.equal(canCreate(existing,mode),!existing&&mode==="register");
  }
});
