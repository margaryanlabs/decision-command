#!/usr/bin/env node
/**
 * Opt-in real-owner acceptance suite for consumer Charts Supabase.
 * No account creation, OTP sends, inserts, updates, writes, merchant activity,
 * or user-identifying output. Tokens must be passed through protected QA env vars
 * by an operator and never committed to GitHub or frontend config.
 *
 * This suite is intentionally NOT part of public CI: without two verified real
 * accounts and at least a visible self profile it exits nonzero, not faux PASS.
 */
import assert from "node:assert/strict";

const origin="https://zomtqhwbkzvgbaxfzxvs.supabase.co";
const key=process.env["VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY"];
const a=process.env["VETO_CHARTS_AB_OWNER_A_TOKEN"];
const b=process.env["VETO_CHARTS_AB_OWNER_B_TOKEN"];
assert.equal(process.env["VETO_CHARTS_SUPABASE_URL"],origin,
 "Owner acceptance never uses the institutional Supabase project");
assert.ok(/^sb_publishable_[A-Za-z0-9_-]{12,}$/.test(key??""),
 "Real public consumer Charts key required");
assert.ok(a&&b&&a!==b,
 "NOT_CERTIFIED: two distinct real Charts owner JWTs required (protected operator environment)");
assert.ok([a,b].every(token=>typeof token==="string"&&token.length>50&&token.length<8192),
 "Private owner JWT has invalid format");
const api=async(url,token)=>{
 const res=await fetch(url,{method:"GET",redirect:"error",cache:"no-store",
  headers:{apikey:key,Authorization:"Bearer "+token,Accept:"application/json"},
  signal:AbortSignal.timeout(9000)});
 const raw=await res.text();
 assert.ok(raw.length<30_000,"QA response too large");
 let body;try{body=JSON.parse(raw);}catch{throw Error("OWNER_QA_NON_JSON_"+res.status);}
 return {status:res.status,body};
};
const verify=async(token)=>{
 const r=await api(origin+"/auth/v1/user",token);
 assert.equal(r.status,200,"AUTH_USER_VERIFICATION_FAILED");
 assert.ok(typeof r.body?.id==="string"&&/^[0-9a-f-]{36}$/i.test(r.body.id),"BAD_AUTH_SUBJECT");
 assert.ok(r.body.email_confirmed_at,"OWNER_EMAIL_NOT_CONFIRMED");
 assert.notEqual(r.body.is_anonymous,true,"ANON_ACCOUNT_NOT_ACCEPTED");
 return r.body.id;
};
const owners=await Promise.all([verify(a),verify(b)]);
assert.notEqual(owners[0],owners[1],"OWNER_A_AND_B_ARE_THE_SAME_USER");
const users=[{token:a,id:owners[0]},{token:b,id:owners[1]}];
const select=async(table,ownerColumn,subjectUser,token,extra="")=>{
 const params=new URLSearchParams({select:ownerColumn,[ownerColumn]:"eq."+subjectUser,limit:"1"});
 if(extra){const [k,v]=extra.split("=");params.set(k,v);}
 return api(origin+"/rest/v1/"+table+"?"+params.toString(),token);
};
const profiles=[];
for(const [i,user] of users.entries()){
 const profile=await select("vc_profiles","user_id",user.id,user.token);
 assert.equal(profile.status,200,"PROFILE_SELF_NOT_READABLE_OWNER_"+i);
 assert.ok(Array.isArray(profile.body)&&profile.body.length===1,
  "NOT_CERTIFIED: real owner "+i+" has no retrievable Charts profile");
 assert.equal(profile.body[0]?.user_id,user.id,"PROFILE_OWNER_ID_MISMATCH");
 profiles.push(profile.body[0]);
}
for(let i=0;i<2;i++){
 const foreign=users[1-i],local=users[i];
 const view=await select("vc_profiles","user_id",foreign.id,local.token);
 assert.ok(view.status===403||(view.status===200&&Array.isArray(view.body)&&view.body.length===0),
  "CROSS_OWNER_PROFILE_EXPOSURE");
}
console.log("PASS two distinct confirmed Charts users: own profile readable, other profile denied");
let fixtureProofs=1,missingFixtures=[];
for(const [table,col,extra] of [
 ["vc_watchlist","user_id",""],
 ["vc_billing_orders","user_id",""],
 ["vc_billing_memberships","user_id",""],
 ["veto_chart_paper_agents","owner_user_id","public_observer=is.false"],
]){
 let sameCount=0;
 for(let i=0;i<2;i++){
  const local=users[i],foreign=users[1-i];
  const view=await select(table,col,local.id,local.token,extra);
  assert.ok(view.status===200||view.status===403,
   "SELF_PERMISSION_ERROR_"+table);
  const observed=view.status===200&&Array.isArray(view.body)&&view.body.length===1;
  if(observed){
   sameCount++;
   assert.equal(view.body[0]?.[col],local.id,"WRONG_SELF_OWNER_"+table);
  }
  const other=await select(table,col,local.id,foreign.token,extra);
  assert.ok(other.status===403||
   (other.status===200&&Array.isArray(other.body)&&other.body.length===0),
   "CROSS_OWNER_PRIVATE_ROW_EXPOSED_"+table);
 }
 if(sameCount){fixtureProofs++;console.log("PASS A/B RLS "+table+" ("+sameCount+" owner fixture(s))");}
 else {missingFixtures.push(table);console.log("INCONCLUSIVE A/B RLS "+table+": no existing private owner fixture");}
}
if(missingFixtures.length) {
 console.error("NOT_CERTIFIED: real fixtures missing for "+missingFixtures.join(",")+
  ". Two-account isolation cannot be fully attested from empty tables.");
 process.exitCode=2;
}else{
 console.log("PASS two-owner account isolation: all sensitive fixture families observed and cross-owner reads denied");
}
