import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("V134 launch preflight never accepts a synthetic signup production mode",()=>{
 const s=read("scripts/veto-charts-v134-candidate-gate.mjs");
 const pkg=JSON.parse(read("package.json"));
 assert.match(pkg.scripts["build:charts-server-v124"],/veto-charts-v134-candidate-gate/);
 for(const name of [
  "VITE_CHARTS_REVIEW","VITE_VETO_CHARTS_MEMBER_EXPERIENCE",
  "VITE_VETO_CHARTS_SYNTHETIC_QA","VITE_VETO_CHARTS_EXISTING_USER_QA",
  "VETO_CHART_MEMORY_WRITE_ENABLED","VETO_CHARTS_SUPABASE_URL",
 ])assert.ok(s.includes(name),name);
 assert.match(s,/audit:charts:gate/);
 assert.match(s,/V134_STRICT_DEPENDENCY_AUDIT_BLOCKED/);
 assert.match(s,/zomtqhwbkzvgbaxfzxvs.supabase.co/);
 assert.doesNotMatch(s,/process\.stdout\.write\(JSON\.stringify\(env\)\)/);
});

test("Charts landing stays release-neutral and honors existing-account-only gate",()=>{
 const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
 for(const stale of ["V109 · RESEARCH CINEMA","V109 / INTERACTIVE EVIDENCE","VETO // V109 EVIDENCE CINEMA"])
  assert.ok(!landing.includes(stale),"stale launch badge: "+stale);
 assert.match(landing,/existingUserOnly\?t\.logIn:t\.create/);
 assert.match(landing,/Регистрация новых аккаунтов пока закрыта/);
 assert.match(landing,/New registrations are temporarily closed/);
 assert.match(landing,/signedIn\?\(ru\?"Личный кабинет":"Dashboard"\):existingUserOnly\?t\.logIn:t\.create/);
});


test("V172 account workspace removes marketing and technical launch warnings from the private overview",()=>{
 const account=read("src/components/charts/veto-charts-account.tsx");
 assert.match(account,/data-v172-workspace="focused"/);
 assert.match(account,/data-v172-quick-tools="true"/);
 assert.doesNotMatch(account,/VetoChartsFounderWelcome|VetoChartsAccessJourney|FOUNDING CIRCLE|РАННИЙ ДОСТУП|data-v134-controlled-access/);
 assert.match(account,/!authenticated&&existingUserOnly&&/);
 assert.match(account,/Вход доступен для существующих аккаунтов/);
 assert.doesNotMatch(account,/RENDER QA \/ REAL CHARTS AUTH · NOT PRODUCTION|Тестовая среда подключена к настоящей авторизации/);
 assert.doesNotMatch(account,/bg-\[#241b24\]|border-\[#6c5660\]/);
 assert.match(account,/Не удалось подключить вход\. Попробуйте позже\./);

 assert.match(account,/VITE_VETO_CHARTS_EXISTING_USER_ONLY/);
 assert.match(account,/VITE_VETO_CHARTS_EXISTING_USER_QA/);
});

test("V172 account keeps payments and Paper as distinct owner-bound areas",()=>{
 const account=read("src/components/charts/veto-charts-account.tsx");
 assert.match(account,/"membership"/);
 assert.match(account,/tab==="membership"\?<section/);
 assert.match(account,/member\?<VetoChartsBillingDashboard key=\{member\.user\.id\}/);
 assert.match(account,/VetoAutoPaperLive/);
 assert.match(account,/VetoChartsPaperPulse/);
 assert.match(account,/favoriteItems\.length/);
 assert.match(account,/chartLinkForSavedMarket/);
 assert.match(account,/tab==="profile"&&<div className="vc73-account-actions"/);
 assert.doesNotMatch(account,/setMember\(\{.*plan:"PRO"/);
});

test("V172 account styling is isolated, compact and mobile safe",()=>{
 const css=read("src/components/charts/veto-charts-v172-account-workspace.css");
 const account=read("src/components/charts/veto-charts-account.tsx");
 assert.match(account,/import "\.\/veto-charts-v172-account-workspace\.css"/);
 assert.match(css,/--vc172-bg:#08090b/);
 assert.match(css,/vc110-shortcuts/);
 assert.match(css,/vc110-stats>div:last-child\{grid-column:auto\}/);
 assert.match(css,/:has\(\.vc73-auth\.vc110-member-mode\) \.vc-global-nav__links/);
 assert.match(css,/@media\(max-width:700px\)/);
 assert.match(css, /prefers-reduced-motion:reduce/);
 assert.doesNotMatch(css,/\.v10-workspace|\.veto-charts-experience|\.veto-chart-canvas/);
});
