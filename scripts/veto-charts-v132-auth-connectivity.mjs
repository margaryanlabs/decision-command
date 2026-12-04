#!/usr/bin/env node
/**
 * V132 test the authentic consumer Charts Auth provider without OTP sends,
 * user creation, session reads, account data or privileged credentials.
 * This is a PUBLIC read-only preflight; no secrets or raw JSON are logged.
 */
import assert from "node:assert/strict";
const origin="https://zomtqhwbkzvgbaxfzxvs.supabase.co";
const configured=process.env["VETO_CHARTS_SUPABASE_URL"]||
  process.env["VITE_VETO_CHARTS_SUPABASE_URL"];
const key=process.env["VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY"]||
  process.env["VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY"];
assert.ok(configured,"V132 Charts Auth URL missing from the build environment");
assert.equal(configured,origin,"V132 must never connect institutional Auth");
assert.ok(/^sb_publishable_[A-Za-z0-9_-]{12,}$/.test(key??""),
 "V132 must use the real public Charts publishable key");
const response=await fetch(origin+"/auth/v1/settings",{
 method:"GET",redirect:"error",cache:"no-store",
 headers:{apikey:key,Accept:"application/json"},
 signal:AbortSignal.timeout(9000),
});
assert.equal(response.status,200,
 "Charts Auth settings not reachable; no OTP email has been requested");
const len=Number(response.headers.get("content-length")??0);
assert.ok(!len||len<32768,"Auth settings unexpectedly large");
const body=await response.text();
assert.ok(body.length<32768,"Auth settings too large");
const settings=JSON.parse(body);
assert.equal(typeof settings,"object");
assert.ok(settings!==null&&!Array.isArray(settings));
const emailEnabled=settings?.external?.email;
if(typeof emailEnabled==="boolean")
 assert.equal(emailEnabled,true,"Charts email provider is disabled");
// Anonymous API permissions are checked against the REAL consumer Data API.
// These RPCs are read-only despite PostgREST's required POST transport.
// No user JWT, user ID, strategy control, fills or account writes are sent.
const readOnlyRpc=async(name)=>{
 const response=await fetch(origin+"/rest/v1/rpc/"+name,{
  method:"POST",redirect:"error",cache:"no-store",
  headers:{apikey:key,Accept:"application/json","Content-Type":"application/json"},
  body:"{}",signal:AbortSignal.timeout(9000),
 });
 const data=await response.text();
 assert.ok(data.length<300_000,"Public Paper RPC response too large");
 let json;try{json=JSON.parse(data);}catch{throw Error("NON_JSON_PAPER_RPC_"+response.status);}
 return {status:response.status,data:json};
};
const restricted=await readOnlyRpc("veto_chart_paper_dashboard");
assert.ok([400,401,403].includes(restricted.status),
 "Anonymous visitor must be denied the owner Paper dashboard");
assert.ok(!Array.isArray(restricted.data?.runs),
 "Anonymous RPC must not return personal Paper runs");
const publicRuns=await readOnlyRpc("veto_chart_paper_public_runs");
assert.equal(publicRuns.status,200,"Public research Paper read RPC must be available");
assert.ok(Array.isArray(publicRuns.data?.runs),"Public Paper RPC must return a list");
assert.ok(publicRuns.data.runs.every(r=>r.public_observer===true),
 "Public Paper RPC must never include private owner runs");
console.log("PASS V132 real anonymous Paper privacy: personal dashboard denied; "+
 "public research RPC contains only observer runs; no writes");

// A success here cannot certify SMTP delivery, OTP length/template,
// redirect allowlist, session persistence, or owner RLS.
console.log("PASS V132 real Charts Auth public settings reached, email provider "+
 (emailEnabled===true?"enabled":"status not advertised")+
 "; no email sent, no account created");
