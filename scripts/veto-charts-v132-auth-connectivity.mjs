#!/usr/bin/env node
/**
 * V132 test the authentic consumer Charts Auth provider without OTP sends,
 * user creation, session reads, account data or privileged credentials.
 * This is a PUBLIC read-only preflight; no secrets or raw JSON are logged.
 */
import assert from "node:assert/strict";
const origin="https://zomtqhwbkzvgbaxfzxvs.supabase.co";
const configured=process.env["VETO_CHARTS_SUPABASE_URL"];
const key=process.env["VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY"];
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
// A success here cannot certify SMTP delivery, OTP length/template,
// redirect allowlist, session persistence, or owner RLS.
console.log("PASS V132 real Charts Auth public settings reached, email provider "+
 (emailEnabled===true?"enabled":"status not advertised")+
 "; no email sent, no account created");
