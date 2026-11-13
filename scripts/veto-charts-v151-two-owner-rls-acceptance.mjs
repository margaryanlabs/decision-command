#!/usr/bin/env node
/**
 * V151 strict real two-owner acceptance — read-only against dedicated Charts.
 *
 * Requires real confirmed account A/B JWTs from a protected operator runtime.
 * Never stores credentials, creates accounts, sends OTP, changes any rows,
 * invokes Paper control/worker RPCs, or displays private identifiers/results.
 *
 * Paper underlying tables are intentionally not granted SELECT to authenticated:
 * test owner dashboard and bounded audit/decision RPCs, NOT direct table reads.
 * No full A/B certification is possible without genuine owner-specific fixtures.
 */
import assert from "node:assert/strict";

const origin="https://zomtqhwbkzvgbaxfzxvs.supabase.co";
const key=process.env["VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY"];
const a=process.env["VETO_CHARTS_AB_OWNER_A_TOKEN"];
const b=process.env["VETO_CHARTS_AB_OWNER_B_TOKEN"];
const requirePaid=process.env["VETO_CHARTS_AB_REQUIRE_BILLING_FIXTURES"]==="true";
assert.equal(process.env["VETO_CHARTS_SUPABASE_URL"],origin,
 "Owner acceptance can only query dedicated consumer Charts");
assert.ok(/^sb_publishable_[A-Za-z0-9_-]{12,}$/.test(key??""),
 "A valid consumer publishable key is required");
assert.ok(a&&b&&a!==b,"NOT_CERTIFIED: distinct verified owner JWTs are required in protected operator env");
assert.ok([a,b].every(v=>v.length>50&&v.length<8192),"Invalid owner JWT length");

const api=async(path,token,body=undefined)=>{
 const response=await fetch(origin+path,{
  method:body===undefined?"GET":"POST",redirect:"error",cache:"no-store",
  headers:{apikey:key,Authorization:"Bearer "+token,Accept:"application/json",
   ...(body===undefined?{}:{"Content-Type":"application/json"})},
  ...(body===undefined?{}:{body:JSON.stringify(body)}),
  signal:AbortSignal.timeout(10000),
 });
 const text=await response.text();
 assert.ok(text.length<150000,"Owner QA response too large");
 let data;try{data=JSON.parse(text)}catch{throw Error("NON_JSON_OWNER_ENDPOINT_HTTP_"+response.status)}
 return {status:response.status,data};
};
const verify=async(token)=>{
 const r=await api("/auth/v1/user",token);
 assert.equal(r.status,200,"AUTH_USER_VERIFICATION_FAILED");
 assert.ok(typeof r.data?.id==="string"&&/^[0-9a-f-]{36}$/i.test(r.data.id),"INVALID_USER_ID");
 assert.ok(r.data.email_confirmed_at,"OWNER_EMAIL_NOT_CONFIRMED");
 assert.notEqual(r.data.is_anonymous,true,"ANONYMOUS_AUTH_IS_NOT_ACCEPTED");
 return r.data.id;
};
const owners=await Promise.all([verify(a),verify(b)]);
assert.ok(owners[0]!==owners[1],"OWNER_A_AND_B_SAME_USER");
const users=[{token:a,id:owners[0]},{token:b,id:owners[1]}];
const select=async(table,col,owner,token)=>{
 const params=new URLSearchParams({select:col,[col]:"eq."+owner,limit:"1"});
 return api("/rest/v1/"+table+"?"+params,token);
};
const rpc=async(name,token,args={})=>api("/rest/v1/rpc/"+name,token,args);
for(const [i,user] of users.entries()){
 const profile=await select("vc_profiles","user_id",user.id,user.token);
 assert.equal(profile.status,200,"OWNER_PROFILE_READ_FAILED");
 assert.ok(Array.isArray(profile.data)&&profile.data.length===1,"NOT_CERTIFIED_OWNER_PROFILE_FIXTURE_"+i);
 assert.ok(profile.data[0].user_id===user.id,"WRONG_PROFILE_OWNER");
 const foreign=await select("vc_profiles","user_id",user.id,users[1-i].token);
 assert.ok(foreign.status===403||(foreign.status===200&&Array.isArray(foreign.data)&&foreign.data.length===0),
  "CROSS_OWNER_PROFILE_EXPOSED");
}
console.log("PASS two genuine confirmed Charts accounts: own profile yes, cross-owner profile no");

const requiredFixtures=[];
const optionalFixtures=[];
const privateTables=[
 ["vc_watchlist","user_id","optional"],
 ["vc_community_bookmarks","user_id","community"],
 ["vc_community_reports","reporter_id","optional"],
 ["vc_community_comment_reports","reporter_id","optional"],
 ["vc_community_follows","follower_id","optional"],
 ["vc_community_reactions","user_id","optional"],
 ["vc_billing_orders","user_id","paid"],
 ["vc_billing_memberships","user_id","paid"],
 ["vc_billing_notifications","user_id","paid"],
];
let communityFixture=false;
for(const [table,col,tier] of privateTables){
 let found=0;
 for(let i=0;i<2;i++){
  const self=users[i],other=users[1-i];
  const own=await select(table,col,self.id,self.token);
  assert.equal(own.status,200,"OWNER_POLICY_UNAVAILABLE_"+table);
  assert.ok(Array.isArray(own.data),"INVALID_OWNER_RESULT_"+table);
  if(own.data.length){
   found++;
   assert.ok(own.data[0]?.[col]===self.id,"WRONG_SELF_ROW_"+table);
  }
  const foreign=await select(table,col,self.id,other.token);
  assert.ok(foreign.status===403||
   (foreign.status===200&&Array.isArray(foreign.data)&&foreign.data.length===0),
   "CROSS_OWNER_EXPOSURE_"+table);
 }
 if(found){
  if(tier==="community")communityFixture=true;
  console.log("PASS owner-only table "+table+" ("+found+" real fixture owner(s))");
 }else{
  (tier==="paid"&&requirePaid?requiredFixtures:optionalFixtures).push(table);
  console.log("INCONCLUSIVE no owner fixture: "+table);
 }
}

// Paper tables are service-only and intentionally have no direct SELECT for
// authenticated. Validate the bounded SECURITY DEFINER owner RPC instead.
const dashboards=await Promise.all(users.map(user=>rpc("veto_chart_paper_dashboard",user.token)));
const privateRuns=[];
for(let i=0;i<dashboards.length;i++){
 const r=dashboards[i];
 assert.equal(r.status,200,"PAPER_DASHBOARD_OWNER_RPC_UNAVAILABLE");
 assert.ok(r.data?.mode==="FORWARD_PAPER","INVALID_PAPER_MODE");
 assert.ok(Array.isArray(r.data.runs),"PAPER_OWNER_RUNS_NOT_ARRAY");
 const own=r.data.runs.filter(item=>item!==null&&item.public_observer===false);
 for(const run of own){
  assert.ok(typeof run.id==="string"&&/^[0-9a-f-]{36}$/i.test(run.id),"INVALID_OWNER_PAPER_ID");
  assert.ok(!dashboards[1-i]?.data?.runs?.some(other=>other?.id===run.id),
   "PRIVATE_PAPER_RUN_PRESENT_IN_BOTH_OWNER_DASHBOARDS");
 }
 privateRuns.push(own);
}
const sample=privateRuns[0][0]??privateRuns[1][0]??null;
if(!sample){
 requiredFixtures.push("PRIVATE_PAPER_OWNER_RUN");
 console.log("INCONCLUSIVE: neither owner has a real private Paper run");
}else{
 const ownerIndex=privateRuns[0].some(r=>r.id===sample.id)?0:1;
 const self=users[ownerIndex],other=users[1-ownerIndex];
 for(const [name,args] of [
  ["veto_chart_paper_decision_chain_v140",{p_run_id:sample.id,p_limit:5}],
  ["veto_chart_paper_audit_status",{p_run_id:sample.id}],
  ["veto_chart_paper_surveillance",{p_run_id:sample.id}],
 ]){
  const mine=await rpc(name,self.token,args);
  assert.equal(mine.status,200,"OWNER_PAPER_RPC_FAILED_"+name);
  assert.ok(mine.data&&typeof mine.data==="object","OWNER_PAPER_RPC_INVALID_"+name);
  const theirs=await rpc(name,other.token,args);
  assert.notEqual(theirs.status,200,"CROSS_OWNER_PRIVATE_RPC_EXPOSED_"+name);
  console.log("PASS bounded Paper RPC other owner denied: "+name);
 }
}

// Community is research-public by design. A real owner-only community fixture
// (bookmarks) is needed to certify community-private data separation.
if(!communityFixture)requiredFixtures.push("PRIVATE_COMMUNITY_BOOKMARK");
if(requiredFixtures.length||optionalFixtures.length)
 console.log("INCONCLUSIVE fixture report: required="+requiredFixtures.join(",")+
  "; optional="+optionalFixtures.join(","));
if(requiredFixtures.length){
 console.error("NOT_CERTIFIED: real owner-specific fixtures required. Never infer security from empty tables.");
 process.exitCode=2;
}else if(requirePaid&&optionalFixtures.some(x=>x.startsWith("vc_billing"))){
 console.error("NOT_CERTIFIED: paid billing owner fixture missing");
 process.exitCode=2;
}else{
 console.log("PASS CORE owner isolation using actual owner RPC and Community fixtures.");
 console.log(requirePaid?"PAID owner fixture policy enforced.":"PAID billing A/B NOT CERTIFIED until real owner transactions exist.");
}
