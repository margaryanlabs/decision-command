import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";

const read=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const brand=read("src/components/charts/veto-charts-v91-intelligence-brand.css");
const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
const account=read("src/components/charts/veto-charts-account.tsx");
const motion=read("src/components/charts/veto-charts-v87-motion-chart.tsx");
const terminal=read("src/components/charts/veto-charts-experience.tsx");
const root=read("review/charts/main.tsx");

test("V91: VETO Intelligence is the sole public brand-red source of truth",()=>{
  const intelligence=read("src/veto-red-theme.css");
  assert.match(intelligence,/--veto-red:\s*#ff553d/i);
  assert.match(brand,/--vc91-red:#ff553d/i);
  assert.match(brand,/--vc91-red-bright:#ff6a55/i);
  assert.match(brand,/--vc91-canvas:#000/i);
  assert.match(brand,/\.vc86-landing,\.vc73-auth/);
  const original=read("public/veto-mark.svg");
  assert.equal(original,read("review/charts/public/veto-mark.svg"));
  assert.match(original,/fill="#ff553d"/i);
  assert.doesNotMatch(original,/#e5364b|#ffcc44|#dca886/i);
});

test("V91: last-loaded scoped override wins old CSS without touching institutional app",()=>{
  for(const path of [account,terminal]){
    assert.match(path,/import "\.\/veto-charts-v91-intelligence-brand\.css";/);
  }
  assert.match(landing,/import "\.\/veto-landing-flagship\.css";/);
  assert.doesNotMatch(landing,/import "\.\/veto-charts-v91-intelligence-brand\.css";/);
  assert.ok(
    account.indexOf('veto-charts-v86-entry.css') <
    account.indexOf('veto-charts-v91-intelligence-brand.css'),
  );
  assert.ok(
    terminal.indexOf('veto-charts-v86-entry.css') <
    terminal.indexOf('veto-charts-v91-intelligence-brand.css'),
  );
  assert.doesNotMatch(brand,/\.(?:veto-client-shell|veto-public-home|veto-sidebar)\s*\{/);
  assert.match(brand,/\.v10-workspace\[data-theme\] \.vc86-terminal-signup/);
});

test("V91: standalone route wiring for landing, terminal, signup and legal",()=>{
  for(const route of ["/veto-charts","/register","/login","/account","/terms","/privacy","/risk-disclosure","/support"]){
    assert.ok(root.includes('path: "'+route+'"') ||
      root.includes('path:"'+route+'"'),"Route missing: "+route);
  }
  assert.match(root,/component:VetoChartsHome/);
  assert.match(root,/component:\s*VetoChartsExperience/);
  assert.match(landing,/const account = signedIn \? "\/account" : existingUserOnly \? "\/login" : "\/register"/);
  assert.match(landing,/href=\{local\("\/veto-charts"\)\}/);
});

test("V91: email signup retains verification + protective input gates",()=>{
  assert.match(account,/normalizeVetoMemberEmail\(email\)/);
  assert.match(account,/disabled=\{busy\|\|!client\|\|otpSeconds>0\|\|!normalizeVetoMemberEmail\(email\)\}/);
  assert.match(account,/disabled=\{busy\|\|!client\|\|!isValidVetoEmailOtp\(code\)\}/);
  assert.match(account,/shouldCreateUser:!existingUserOnly&&mode==="register"/);
  assert.match(account,/auth\.verifyOtp\(/);
  assert.match(account,/type:"email"/);
  assert.match(account,/VETO_EMAIL_OTP_RETRY_MS/);
  assert.match(account,/if\(\/email address not authorized\|not authorized to send\|recipient not authorized\/i\.test\(original\)\)\s*return accountAuthError\("emailRestricted"\)/);
  const copy=read("src/lib/veto-account-auth-copy.ts");
  assert.match(copy,/emailRestricted: "This address is not authorized by Supabase test email\. Configure your own SMTP to support all sign-ups\."/);
  assert.match(copy,/emailRestricted: "Адрес не разрешён тестовой почтой Supabase\. Для регистрации всех пользователей необходимо подключить собственный SMTP\."/);
  assert.match(account,/const emailPublicReady=v86PublicEmailReadiness\(/);
  const identity=read("src/lib/veto-charts-identity.ts");
  assert.match(identity,/verifiedVetoChartsPublicConfig/);
  const gate=read("src/domain/veto-charts-public-origin.ts");
  assert.match(gate,/sb_publishable_/);
  assert.match(gate,/zomtqhwbkzvgbaxfzxvs\.supabase\.co/);
  assert.doesNotMatch(gate,/iabqsmenoiksrnyoxabz/);
  assert.doesNotMatch(identity,/service_role|sb_secret_/);
});

test("V91: interactive chart keeps real user controls, bounded motion and honest demo",()=>{
  for(const pattern of [
    /onPointerMove=/,/onPointerLeave=/,/IntersectionObserver/,
    /prefers-reduced-motion: reduce/,/visibilitychange/,
    /onChange=\{event=>scrubTo/,/data-v89-scrubber="true"/,
    /onClick=\{restart\}/,/onClick=\{\(\)=>chooseFrame\(next\)\}/,
    /setPlaybackSpeed/,/setShowStructure/,/setShowLevels/,
    /const shade=bull\?"#3acb9e":"#ff553d"/,
    /не котировки и не торговый сигнал/i,
  ]) assert.match(motion,pattern);
  assert.doesNotMatch(motion,/fetch\(|WebSocket\(|Math\.random\(/);
  assert.match(brand,/@media\(prefers-reduced-motion:reduce\)/);
  assert.match(brand,/@keyframes vc91-chart-sweep/);
});
