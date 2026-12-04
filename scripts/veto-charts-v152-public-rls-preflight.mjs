#!/usr/bin/env node
/**
 * V152 read-only live anonymous Data API inspection against consumer Charts.
 * No private service-role key, credentials, OTP, writes, or row contents are logged.
 *
 * PASS means no protected rows were available to an anonymous request at the time
 * of the test. It does NOT attest correct two-owner authenticated isolation.
 */
import assert from "node:assert/strict";

const origin="https://zomtqhwbkzvgbaxfzxvs.supabase.co";
const key=process.env["VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY"]??
 process.env["VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY"];
assert.equal(process.env["VETO_CHARTS_SUPABASE_URL"],origin,
 "Anonymous audit may only inspect dedicated consumer Charts");
assert.ok(/^sb_publishable_[A-Za-z0-9_-]{12,}$/.test(key??""),
 "Anonymous audit requires enabled consumer publishable key");

const targets=[
 "vc_profiles","vc_watchlist",
 "vc_billing_orders","vc_billing_memberships","vc_billing_events",
 "vc_billing_notifications","vc_billing_founding_seats",
 "vc_community_reports",
 "veto_chart_paper_fills","veto_chart_paper_ticks","veto_chart_paper_audit_chain",
];
for(const table of targets){
 const url=origin+"/rest/v1/"+table+"?select=*&limit=1";
 const response=await fetch(url,{
  method:"GET",cache:"no-store",redirect:"error",
  headers:{apikey:key,accept:"application/json"},
  signal:AbortSignal.timeout(9000)
 });
 const raw=await response.text();
 assert.ok(raw.length<40_000,table+": unexpected response size");
 if(response.status===200){
  let rows;
  try{rows=JSON.parse(raw);}catch{throw Error("NON_JSON_ANON_RESULT_"+table);}
  assert.ok(Array.isArray(rows),table+": expected limited row array");
  assert.equal(rows.length,0,"ANONYMOUS_PRIVATE_ROW_EXPOSED: "+table);
 }else{
  assert.ok([401,403,404].includes(response.status),
   table+": permission denial expected, got HTTP "+response.status);
 }
 console.log("PASS anon private row boundary: "+table+" ("+
  (response.status===200?"zero rows":"restricted")+")");
}
console.log("PASS V152 anonymous Charts RLS: "+targets.length+
 " protected tables had no anonymous rows; two authenticated owners NOT CERTIFIED");
