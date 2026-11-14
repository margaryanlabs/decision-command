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

test("V171 ecosystem has five real product routes and never modifies terminal charts",()=>{
 const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
 const css=read("src/components/charts/veto-charts-v171-ecosystem.css");
 const rooms=read("src/components/charts/veto-charts-v171-rooms.css");
 assert.match(landing,/id="ecosystem"/);
 for(const route of ['/veto-charts','/account?view=bots','/eye-lite','/academy','/community'])
  assert.ok(landing.includes(route),route);
 for(const mark of ['VETO Charts','Paper Bot','Eye Lite','Academy','Community','data-vc171-ecosystem'])
  assert.ok(landing.includes(mark),mark);
 assert.match(landing,/<VetoV87MotionChart ru=\{ru\}\/>/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(css,/max-width:570px/);
 assert.ok(!rooms.includes('.v10-workspace')&&!rooms.includes('.veto-terminal'));
 for(const path of ['src/routes/academy.tsx','src/components/charts/veto-charts-community.tsx','src/components/charts/veto-eye-lite.tsx','src/components/charts/veto-charts-account.tsx'])
  assert.match(read(path),/veto-charts-v171-rooms\.css/);
});
