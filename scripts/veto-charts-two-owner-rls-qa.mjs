#!/usr/bin/env node
/**
 * S01 / VETO Charts two-owner privacy preflight.
 * Read-only, exact Charts project only. Requires two DISTINCT verified
 * short-lived test-user JWTs. NEVER log tokens, emails or returned rows.
 *
 * This script verifies existing owner-scoped profile rows and cross-owner
 * requests, plus anon denial. It cannot certify every write, Storage, private
 * RPC or email redirect; these require additional manual/automated QA.
 */
import assert from "node:assert/strict";

const origin="https://zomtqhwbkzvgbaxfzxvs.supabase.co";
const url=process.env["VETO_CHARTS_SUPABASE_URL"];
const key=process.env["VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY"] ??
  process.env["VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY"];
const jwtA=process.env["VETO_CHARTS_OWNER_A_JWT"];
const jwtB=process.env["VETO_CHARTS_OWNER_B_JWT"];
assert.equal(url,origin,"QA restricted to the dedicated Charts Supabase project");
assert.ok(/^sb_publishable_[A-Za-z0-9_-]{12,}$/.test(key??""),
  "Charts publishable key required; never pass service_role");
assert.ok(typeof jwtA==="string" && jwtA.split(".").length===3 &&
          typeof jwtB==="string" && jwtB.split(".").length===3 &&
          jwtA!==jwtB,"Two DISTINCT short-lived test access tokens required");

async function request(path,jwt) {
  const response=await fetch(origin+path,{
    method:"GET",cache:"no-store",redirect:"error",
    headers:{apikey:key,accept:"application/json",
      ...(jwt?{authorization:"Bearer "+jwt}:{})},
    signal:AbortSignal.timeout(9000),
  });
  const raw=await response.text();
  assert.ok(raw.length<80_000,"Unexpected response size at protected endpoint");
  let json=null;
  if(raw) try{json=JSON.parse(raw);}catch{throw Error("NON_JSON_QA_RESPONSE: "+path.split("?")[0]);}
  return {status:response.status,json};
}
async function identity(token,tag){
  const {status,json}=await request("/auth/v1/user",token);
  assert.equal(status,200,"Cannot validate "+tag+" bearer token");
  assert.ok(typeof json?.id==="string" && /^[0-9a-f-]{36}$/i.test(json.id),
    tag+" did not resolve to a valid owner identity");
  assert.ok(json.email_confirmed_at || json.confirmed_at,
    tag+" email is not verified");
  return json.id;
}
const A=await identity(jwtA,"OWNER_A");
const B=await identity(jwtB,"OWNER_B");
assert.notEqual(A,B,"OWNERS_A_AND_B_MUST_BE_DIFFERENT");

const targets=[
  "vc_profiles","vc_watchlist","vc_chart_presets",
  "vc_billing_orders","vc_billing_memberships",
  "vc_billing_notifications","vc_entitlements",
];
const escapeFilter=id=>encodeURIComponent("eq."+id);
async function rows(table,token,otherId){
  const path="/rest/v1/"+table+"?select=user_id&user_id="+escapeFilter(otherId)+"&limit=1";
  const {status,json}=await request(path,token);
  if(status===401||status===403||status===404) return "DENIED";
  assert.equal(status,200,"Unexpected HTTP "+status+" for "+table);
  assert.ok(Array.isArray(json),table+" did not return an array");
  assert.equal(json.length,0,"CROSS_OWNER_ROW_VISIBLE: "+table);
  return "EMPTY";
}
// Positive control: both accounts must have own profile rows. An empty DB
// cannot magically pass as certified user isolation.
for(const [label,token,id] of [["OWNER_A",jwtA,A],["OWNER_B",jwtB,B]]){
  const path="/rest/v1/vc_profiles?select=user_id&user_id="+escapeFilter(id)+"&limit=1";
  const {status,json}=await request(path,token);
  assert.equal(status,200,label+" profile query failed");
  assert.ok(Array.isArray(json) && json.length===1 && json[0].user_id===id,
    label+" own profile not provisioned; cannot certify two-owner isolation");
}
for(const table of targets){
  const resultA=await rows(table,jwtA,B);
  const resultB=await rows(table,jwtB,A);
  const guest=await request("/rest/v1/"+table+"?select=user_id&limit=1");
  assert.ok(guest.status===401||guest.status===403||guest.status===404||
    guest.status===200&&Array.isArray(guest.json)&&guest.json.length===0,
    "ANON_PRIVATE_ROW_VISIBLE: "+table);
  console.log("PASS cross-owner/guest boundary: "+table+
    " (A:"+resultA+", B:"+resultB+")");
}
// Service-only events have no user_id: direct access must reveal zero rows
// to both signed-in users and guests (read-only, no entitlement writes).
for(const [label,token] of [["OWNER_A",jwtA],["OWNER_B",jwtB],["GUEST",null]]){
  const {status,json}=await request("/rest/v1/vc_billing_events?select=id&limit=1",token);
  if(status===200){
    assert.ok(Array.isArray(json) && json.length===0,
      "SERVICE_ONLY_BILLING_EVENT_VISIBLE_TO_"+label);
  } else {
    assert.ok([401,403,404].includes(status),
      "Unexpected billing event access for "+label);
  }
}
console.log("PASS service-only billing events: guest and both owners have no direct access");
console.log("PASS S01: two confirmed independent Charts owners, own-profile positive control, "+
  targets.length+" owner-scoped tables plus service-only events; private RPC and storage NOT certified");
