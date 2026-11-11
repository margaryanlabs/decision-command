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
