import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const auth=read("src/lib/veto-charts-auth.server.ts");
const memoryServer=read("src/lib/chart-prospective-memory.server.ts");
const memoryUI=read("src/components/charts/veto-charts-prospective-memory.tsx");
const passport=read("src/components/charts/veto-charts-v122-evidence-passport.tsx");
const routes=[
 "src/routes/api.charts-memory.ts",
 "src/routes/api.charts-memory-assess.ts",
 "src/routes/api.charts-decision-evidence.ts",
].map(read);

test("V124 owner identity bound to exact Charts project, never institutional fallback",()=>{
 assert.match(auth,/https:\/\/zomtqhwbkzvgbaxfzxvs\.supabase\.co/);
 assert.match(auth,/vetoChartsPublicServerConfig\(\)/);
 assert.match(auth,/VETO_CHARTS_AUTH_ORIGIN/);
 assert.match(auth,/!u\.username/);
 assert.match(auth,/!u\.password/);
 assert.match(auth,/!u\.search/);
 assert.match(auth,/!u\.hash/);
 assert.match(auth,/response=await fetch\(config\.url\+"\/auth\/v1\/user"/);
 assert.match(auth,/UUID\.test\(id\)/);
 assert.match(auth,/AbortSignal\.timeout\(6000\)/);
 assert.doesNotMatch(auth,/resolvePublicSupabaseConfig|VERIFIED_SUPABASE_URL|iabqsmenoiksrnyoxabz/);
});

test("V124 dedicated server secret only; institutional secret cannot become Charts authority",()=>{
 assert.match(auth,/VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY/);
 assert.match(memoryServer,/vetoChartsOwnerStorageConfig/);
 assert.match(auth,/secret===publicConfig\.publishableKey/);
 assert.doesNotMatch(auth,/process\.env\["SUPABASE_SERVICE_ROLE_KEY"\]|process\.env\.SUPABASE_SERVICE_ROLE_KEY/);
 assert.doesNotMatch(memoryServer,/process\.env\.SUPABASE_SERVICE_ROLE_KEY/);
 assert.match(memoryServer,/if \(!config\) return \{ status: "NOT_CONFIGURED"/);
 assert.match(memoryServer,/VETO_CHART_MEMORY_WRITE_ENABLED/);
});

test("V124 all owner API routes verify Charts-only token before database read",()=>{
 for(const route of routes){
   assert.match(route,/verifyVetoChartsUser\(request\)/);
   assert.match(route,/AUTH_REQUIRED/);
   assert.doesNotMatch(route,/verifySupabaseUser|veto-public-readout/);
 }
 assert.match(routes[2],/readOwnedChartDecisionEvidence\(user\.id,receiptId\)/);
 assert.match(memoryServer,/owner_id:"eq\."\+ownerId,receipt_id:"eq\."\+receiptId/);
});

test("V124 UI consumes the same Charts identity and aborts on session transition",()=>{
 for(const ui of [memoryUI,passport]){

  assert.match(ui,/vetoChartsSupabase\(\)\?\.auth\.onAuthStateChange/);
  assert.doesNotMatch(ui,/from ["']@\/lib\/supabase["']/);
  assert.doesNotMatch(ui,/SUPABASE_SERVICE_ROLE_KEY|DATABASE_URL/);
 }
 // Memory uses a verified owner and a shared Charts client instance.
 assert.match(memoryUI,/const client\s*=\s*vetoChartsSupabase\(\);/);
 assert.match(memoryUI,/const before\s*=\s*await client\?\.auth\.getUser\(\);/);
 assert.match(memoryUI,/const session\s*=\s*await client\?\.auth\.getSession\(\);/);
 assert.match(memoryUI,/session\?\.data\.session\?\.user\.id\s*!==\s*verifiedOwner/);
 assert.match(memoryUI,/after\?\.data\.user\?\.id !== verifiedOwner/);
 assert.match(passport,/vetoChartsSupabase\(\)\?\.auth\.getSession\(\)/);
 assert.match(memoryUI,/revision\.current\+\+/);
 assert.match(passport,/controller\.abort\(\)/);
 assert.ok(passport.indexOf("const subscription=vetoChartsSupabase()?.auth.onAuthStateChange")<
            passport.indexOf("void inspect();"));
 assert.ok(memoryUI.indexOf("const subscription=vetoChartsSupabase()?.auth.onAuthStateChange")<
            memoryUI.indexOf("void load(controller.signal);"));
});

test("V124 backend liveness is not a trading or owner authorization",()=>{
 const health=read("src/routes/api.charts-server-health.ts");
 assert.match(health,/createFileRoute\("\/api\/charts-server-health"\)/);
 assert.match(health,/vetoChartsPublicServerConfig/);
 assert.match(health,/memoryStore/);
 assert.match(health,/prospectiveWritesEnabled:process\.env\["VETO_CHART_MEMORY_WRITE_ENABLED"\]==="true"/);
 assert.match(health,/authorizesTrade:false/);
 assert.match(health,/institutionalPrivateLink:"NOT_CONNECTED"/);
 assert.doesNotMatch(health,/return \{.*serviceRoleKey|process\.env\.SUPABASE_SERVICE_ROLE_KEY/);
});
