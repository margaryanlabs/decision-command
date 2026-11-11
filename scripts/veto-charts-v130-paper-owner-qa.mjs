#!/usr/bin/env node
/** Read-only, TWO REAL USER Paper boundary check. Never log bearer tokens,
 * account IDs, run IDs, financial balances or privileged JSON responses.
 * Run manually, not in CI. No bot control/write methods exist in this script.
 */
import assert from "node:assert/strict";
const host="https://zomtqhwbkzvgbaxfzxvs.supabase.co";
const key=process.env["VETO_CHARTS_QA_PUBLISHABLE_KEY"];
const a=process.env["VETO_CHARTS_QA_OWNER_JWT"];
const b=process.env["VETO_CHARTS_QA_OTHER_JWT"];
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
if(!/^sb_publishable_[A-Za-z0-9_-]{12,}$/.test(key??"")||
   !a||!b||a===b)throw Error("NEED_TWO_DISTINCT_REAL_CHARTS_QA_SESSIONS");
const json=async(response)=>{
 const raw=await response.text();
 if(raw.length>100000)throw Error("RESPONSE_TOO_LARGE");
 try{return JSON.parse(raw);}catch{throw Error("NON_JSON_RESPONSE_"+response.status);}
};
const request=async(path,token,body)=>{
 const response=await fetch(host+path,{
  method:body===undefined?"GET":"POST",redirect:"error",cache:"no-store",
  signal:AbortSignal.timeout(14000),
  headers:{apikey:key,Authorization:"Bearer "+token,Accept:"application/json",
    ...(body===undefined?{}:{"Content-Type":"application/json"})},
  ...(body===undefined?{}:{body:JSON.stringify(body)}),
 });
 return {status:response.status,data:await json(response)};
};
const rpc=(name,token,input={})=>{
 if(!["veto_chart_paper_dashboard","veto_chart_paper_evidence",
 "veto_chart_paper_audit_status","veto_chart_paper_surveillance",
 "veto_chart_paper_public_runs"].includes(name))
  throw Error("RPC_NOT_READ_ONLY_ALLOWLISTED");
 return request("/rest/v1/rpc/"+name,token,input);
};
const ua=await request("/auth/v1/user",a),ub=await request("/auth/v1/user",b);
assert.equal(ua.status,200);assert.equal(ub.status,200);
assert.ok(uuid.test(ua.data?.id??"")&&uuid.test(ub.data?.id??""));
assert.notEqual(ua.data.id,ub.data.id,"must be two different verified users");
const owner=await rpc("veto_chart_paper_dashboard",a);
const other=await rpc("veto_chart_paper_dashboard",b);
assert.equal(owner.status,200);assert.equal(other.status,200);
assert.ok(Array.isArray(owner.data?.runs)&&Array.isArray(other.data?.runs));
const run=owner.data.runs.find(x=>x?.public_observer===false&&uuid.test(x?.id??""));
if(!run)throw Error("OWNER_A_HAS_NO_PRIVATE_FORWARD_PAPER_RUN; no writes made");
assert.ok(!other.data.runs.some(x=>x.id===run.id));
const ownedEvidence=await rpc("veto_chart_paper_evidence",a,
 {p_run_id:run.id,p_page_limit:3});
assert.equal(ownedEvidence.status,200);
assert.equal(ownedEvidence.data?.id,run.id);
assert.equal(ownedEvidence.data?.public_observer,false);
for(const fn of ["veto_chart_paper_evidence",
 "veto_chart_paper_audit_status","veto_chart_paper_surveillance"]){
 const inputs={p_run_id:run.id,
  ...(fn==="veto_chart_paper_evidence"?{p_page_limit:3}:{})};
 const foreign=await rpc(fn,b,inputs);
 assert.ok([400,401,403,404].includes(foreign.status),fn+" must deny");
 assert.equal(foreign.data?.message,"PAPER_RUN_NOT_FOUND");
 assert.equal(foreign.data?.fills,undefined);
 assert.equal(foreign.data?.equity_usd,undefined);
}
for(const token of [a,b]){
 const published=await rpc("veto_chart_paper_public_runs",token);
 assert.equal(published.status,200);
 assert.ok(Array.isArray(published.data?.runs));
 assert.ok(published.data.runs.every(x=>x.public_observer===true));
 assert.ok(!published.data.runs.some(x=>x.id===run.id));
}
console.log("PASS V130 REAL PAPER AUTH: A owns, B cannot enumerate, three private evidence denials, public-only output; NO WRITES");
