import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("owner A/B acceptance uses exact Charts Supabase and no trusted synthetic identity",()=>{
 const script=read("scripts/veto-charts-v151-two-owner-rls-acceptance.mjs");
 assert.match(script,/zomtqhwbkzvgbaxfzxvs\.supabase\.co/);
 assert.match(script,/VETO_CHARTS_AB_OWNER_A_TOKEN/);
 assert.match(script,/VETO_CHARTS_AB_OWNER_B_TOKEN/);
 assert.match(script,/AUTH_USER_VERIFICATION_FAILED/);
 assert.match(script,/OWNER_EMAIL_NOT_CONFIRMED/);
 assert.match(script,/OWNER_A_AND_B_SAME_USER/);
 assert.ok(script.includes('assert.ok(owners[0]!==owners[1]'),"Owner identity comparison must not print identifiers");
 assert.ok(!script.includes('assert.notEqual(owners[0],owners[1]'),"Avoid PII in AssertionError diff");
 assert.ok(!script.includes('assert.equal(profile.data[0].user_id'),"Avoid printing owner profile UUID");
 assert.match(script,/NOT_CERTIFIED/);
 assert.doesNotMatch(script,/supabase\.auth\.signUp|signInWithOtp|createUser|insert\(|delete\(|update\(/);
});

test("Paper two-owner QA uses actual authorized RPC, not forbidden table SELECT",()=>{
 const script=read("scripts/veto-charts-v151-two-owner-rls-acceptance.mjs");
 assert.match(script,/rpc\("veto_chart_paper_dashboard"/);
 assert.match(script,/veto_chart_paper_decision_chain_v140/);
 assert.match(script,/veto_chart_paper_audit_status/);
 assert.match(script,/veto_chart_paper_surveillance/);
 assert.match(script,/PRIVATE_PAPER_RUN_PRESENT_IN_BOTH_OWNER_DASHBOARDS/);
 assert.match(script,/CROSS_OWNER_PRIVATE_RPC_EXPOSED/);
 assert.doesNotMatch(script,/select\("veto_chart_paper_agents"/);
 assert.doesNotMatch(script,/rpc\("veto_chart_paper_control"/);
 assert.doesNotMatch(script,/rpc\("veto_chart_paper_worker_record"/);
});

test("no empty private fixtures can be reported as full authenticated isolation proof",()=>{
 const script=read("scripts/veto-charts-v151-two-owner-rls-acceptance.mjs");
 assert.match(script,/PRIVATE_PAPER_OWNER_RUN/);
 assert.match(script,/PRIVATE_COMMUNITY_BOOKMARK/);
 assert.match(script,/NOT_CERTIFIED: real owner-specific fixtures required/);
 assert.match(script,/VETO_CHARTS_AB_REQUIRE_BILLING_FIXTURES/);
 assert.match(script,/PAID billing A\/B NOT CERTIFIED/);
 for(const table of ["vc_community_bookmarks","vc_community_reports",
   "vc_community_comment_reports","vc_community_follows",
   "vc_billing_orders","vc_billing_memberships"]){
  assert.ok(script.includes('"'+table+'"'),"Missing owner boundary "+table);
 }
});

test("explicit A/B command remains operator-only, not part of public QA build",()=>{
 const pack=JSON.parse(read("package.json"));
 assert.match(pack.scripts["qa:charts-v151-two-owner"],/two-owner-rls-acceptance\.mjs/);
 assert.doesNotMatch(pack.scripts["qa:charts-v151-ssr"],/two-owner/);
 assert.doesNotMatch(pack.scripts.prebuild,/two-owner/);
});
