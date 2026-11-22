#!/usr/bin/env node
/** V134 non-privileged candidate safety gate. Never prints or persists keys. */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
const env=process.env;
if(env.VETO_CHARTS_PRODUCTION_CANDIDATE!=="true"){
 console.log("V134 candidate preflight: staging/QA mode, strict gate not requested");
}else{
 const expected="https://zomtqhwbkzvgbaxfzxvs.supabase.co";
 assert.equal(env.VITE_VETO_CHARTS_PRODUCT_SITE,"true",
   "Live Charts must render Charts membership, never institutional $99 pricing");
 assert.equal(env.VITE_CHARTS_REVIEW,"false","QA review flag must be OFF");
 assert.equal(env.VITE_VETO_CHARTS_MEMBER_EXPERIENCE,"true",
   "Product/member features must remain active without review mode");
 assert.equal(env.VITE_VETO_CHARTS_SYNTHETIC_QA,"false",
   "No synthetic account fixtures in real Auth candidate");
 const signupRestricted=env.VITE_VETO_CHARTS_EXISTING_USER_QA==="true"||
   env.VITE_VETO_CHARTS_EXISTING_USER_ONLY==="true";
 const publicSignup=env.VITE_VETO_CHARTS_EXISTING_USER_QA==="false"&&
   env.VITE_VETO_CHARTS_EXISTING_USER_ONLY==="false";
 assert.ok(signupRestricted||publicSignup,
   "Explicitly choose restricted auth or set both existing-user flags to false for public signup");
 assert.equal(env.VITE_VETO_CHARTS_SUPABASE_URL,expected,
   "Only consumer Charts Supabase is allowed");
 assert.equal(env.VETO_CHARTS_SUPABASE_URL,expected,
   "Only consumer Charts SSR identity is allowed");
 assert.ok(/^sb_publishable_[A-Za-z0-9_-]{12,}$/.test(
   env.VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY??""),
   "Candidate must have a browser-safe publishable key");
 assert.ok(env.VETO_CHART_MEMORY_WRITE_ENABLED==="false"||
   (env.VETO_CHART_MEMORY_WRITE_ENABLED==="true"&&env.VETO_CHART_MEMORY_WRITES_ACCEPTED==="true"),
   "Public Memory writes require two-owner hosted acceptance");
 assert.ok(!env.VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY,
   "Private Memory service role must not be enabled on this staging gate");
 const audit=spawnSync("npm",["run","audit:charts:gate"],{
   encoding:"utf8",timeout:200000,maxBuffer:500000,
   env,
 });
 // Strict audit output contains advisory names, no app credentials.
 if(audit.stdout)process.stdout.write(audit.stdout.slice(-14000));
 if(audit.stderr)process.stderr.write(audit.stderr.slice(-2000));
 if(audit.status!==0)throw Error("V134_STRICT_DEPENDENCY_AUDIT_BLOCKED");
 console.log("PASS V134: real Charts Auth configuration, Memory rollout controls and strict dependency audit");
}
