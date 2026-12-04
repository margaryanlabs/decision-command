import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("V132 real-auth preflight verifies only public provider settings",()=>{
 const s=source("scripts/veto-charts-v132-auth-connectivity.mjs");
 const pkg=JSON.parse(source("package.json"));
 assert.match(pkg.scripts["build:charts-server-v124"],/veto-charts-v132-auth-connectivity\.mjs/);
 assert.match(s,/zomtqhwbkzvgbaxfzxvs\.supabase\.co/);
 assert.match(s,/\/auth\/v1\/settings/);
 assert.match(s,/method:"GET"/);
 assert.doesNotMatch(s,/signInWithOtp|verifyOtp|signUp|createUser|veto_chart_paper_control/);
 assert.doesNotMatch(s,/console\.log\(settings\)|console\.log\(key\)|console\.log\(body\)/);
});
