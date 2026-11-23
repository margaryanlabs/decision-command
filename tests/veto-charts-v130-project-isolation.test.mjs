import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {verifiedVetoChartsPublicConfig,verifiedVetoChartsQaConfig,VETO_CHARTS_PUBLIC_ORIGIN}
 from "../src/domain/veto-charts-public-origin.ts";
const read=(f)=>readFileSync(new URL("../"+f,import.meta.url),"utf8");
const correct="https://zomtqhwbkzvgbaxfzxvs.supabase.co";
const key="sb_publishable_dummy_public_123456789012";
test("V130 accepts only exact Charts HTTPS origin and browser publishable key",()=>{
 assert.equal(VETO_CHARTS_PUBLIC_ORIGIN,correct);
 assert.deepEqual(verifiedVetoChartsPublicConfig(correct,key),
  {url:correct,publishableKey:key});
 for(const origin of ["https://iabqsmenoiksrnyoxabz.supabase.co",
  "https://zomtqhwbkzvgbaxfzxvs.supabase.co.attacker.invalid",
  "http://zomtqhwbkzvgbaxfzxvs.supabase.co",correct+"/other",
  correct+"?next=secret",correct+"#token","https://zomtqhwbkzvgbaxfzxvs.invalid",
  "https://user:pass@zomtqhwbkzvgbaxfzxvs.supabase.co"])
    assert.equal(verifiedVetoChartsPublicConfig(origin,key),null,origin);
 for(const invalid of ["sb_secret_0123456789","service_role","sb_publishable_x",null,123])
    assert.equal(verifiedVetoChartsPublicConfig(correct,invalid),null);
});
test("V130 both server and browser reject institutional identity fallback",()=>{
 const browser=read("src/lib/veto-charts-identity.ts");
 const server=read("src/lib/veto-charts-auth.server.ts");
 const paper=read("src/components/charts/veto-charts-v129-paper-dock.tsx");
 assert.match(browser,/verifiedVetoChartsPublicConfig/);
 assert.match(browser,/if \(!config\) return null/);
 assert.match(server,/zomtqhwbkzvgbaxfzxvs\.supabase\.co/);
 assert.match(server,/VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY/);
 assert.doesNotMatch(browser,/SUPABASE_SERVICE_ROLE_KEY|iabqsmenoiksrnyoxabz/);
 assert.match(paper,/veto_chart_paper_dashboard/);
 assert.match(paper,/verify\.data\.user\?\.id!==ownerId/);
});

test("the QA review requires its exact origin and separate Charts QA project", () => {
 const qa = "https://gwkuwnjwlquolcnwlxug.supabase.co";
 const site = "https://veto-charts-decision-cockpit-qa.onrender.com";
 assert.deepEqual(verifiedVetoChartsQaConfig(site,qa,key), {url:qa,publishableKey:key});
 assert.equal(verifiedVetoChartsQaConfig(site,correct,key), null);
 assert.equal(verifiedVetoChartsQaConfig("https://vetointelligence.com",qa,key), null);
 assert.equal(verifiedVetoChartsQaConfig(site+".evil.invalid",qa,key), null);
 assert.equal(verifiedVetoChartsQaConfig(site,qa+"/other",key), null);
 assert.equal(verifiedVetoChartsPublicConfig(qa,key), null);
});
