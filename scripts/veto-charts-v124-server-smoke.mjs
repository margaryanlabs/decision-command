#!/usr/bin/env node
/**
 * Safe, read-only V124 full-stack Render server acceptance probe.
 * Does NOT create accounts, use privileged keys, write memory, or place trades.
 * Set VETO_CHARTS_V124_QA_ORIGIN to the exact staging HTTPS origin.
 */
import assert from "node:assert/strict";
const origin=process.env["VETO_CHARTS_V130_QA_ORIGIN"]||
  process.env["VETO_CHARTS_V124_QA_ORIGIN"];
if(!origin)throw Error("V124_QA_ORIGIN_REQUIRED");
const parsed=new URL(origin);
assert.equal(parsed.protocol,"https:");
assert.equal(parsed.origin,origin);
assert.match(parsed.hostname,/^veto-charts-v(?:124|130)-[a-z0-9-]+\.onrender\.com$/);
const req=async(path,expected,authorization)=>{
 const r=await fetch(origin+path,{
  method:"GET",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(60000),
  headers:{Accept:"application/json",...(authorization?{Authorization:"Bearer "+authorization}:{})},
 });
 const ct=r.headers.get("content-type")??"";
 assert.match(ct,/application\/json/,"API must not silently return static HTML: "+path);
 assert.equal(r.status,expected,"HTTP status mismatch: "+path);
 assert.match(r.headers.get("cache-control")??"",/no-store/);
 const text=await r.text();
 assert.ok(text.length<12000,"API response unbounded");
 const body=JSON.parse(text);
 assert.ok(body&&typeof body==="object"&&!Array.isArray(body));
 assert.notEqual(body.authorizesTrade,true);
 if(expected!==200)assert.equal(body.evidence,undefined);
 return body;
};
const health=await req("/api/charts-server-health",200);
assert.equal(health.service,"veto-charts-api-v124");
assert.equal(health.chartsIdentity,"CHARTS_ONLY");
assert.equal(health.prospectiveWritesEnabled,false);
assert.equal(health.authorizesTrade,false);
assert.equal(health.institutionalPrivateLink,"NOT_CONNECTED");
const uuid="00000000-0000-4000-8000-000000000001";
const path="/api/charts-decision-evidence?receiptId="+uuid;
const unauthorized=await req(path,401);
assert.equal(unauthorized.code,"AUTH_REQUIRED");
const absent=await req("/api/charts-memory",401);
assert.equal(absent.code,"AUTH_REQUIRED");
const rejected=await fetch(origin+"/api/charts-memory-assess",{
  method:"GET",redirect:"error",signal:AbortSignal.timeout(60000),
});
const rejectedType=rejected.headers.get("content-type")??"";
const rejectedBody=(await rejected.text()).slice(0,5000);
assert.ok([404,405].includes(rejected.status)||
 (rejected.status===200&&rejectedType.includes("text/html")&&
 rejectedBody.includes("Outside the decision boundary.")),
 "GET must not execute the POST-only outcome evaluator");
const bad=await req(path+"&extra=1",400);
assert.equal(bad.code,"INVALID_REQUEST");
const badSymbol=await req("/api/veto-public-readout?symbol=INVALID!",400);
assert.equal(badSymbol.authorizesTrade,false);
const response=await fetch(origin+"/veto-charts",{
  redirect:"follow",signal:AbortSignal.timeout(60000),
});
assert.equal(response.status,200,"SSR chart route must load");
assert.match(response.headers.get("content-type")??"",/text\/html/);
assert.ok((await response.text()).includes("VETO"),"Expected SSR chart app HTML");
console.log("PASS V124 full-stack Render health, exact Charts auth scope, 401 private endpoints, 400 invalid inputs, served SSR HTML");
