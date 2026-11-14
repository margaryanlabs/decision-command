import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
 CHARTS_CAPABILITY_MIN_PLAN,decideChartsCapability,resolveChartsOwnerTier,
} from "../src/domain/veto-charts-tier-access.ts";
const read=p=>readFileSync(new URL(p,import.meta.url),"utf8");
const A="11111111-1111-4111-8111-111111111111";
const B="22222222-2222-4222-8222-222222222222";
const now=1_800_000_000_000;
const future=new Date(now+86_400_000).toISOString();
const past=new Date(now-1).toISOString();
const row=(plan="PRO",status="active",until=future,id=A)=>({
 user_id:id,plan_code:plan,status,active_from:past,active_until:until,
});
const legacy=(until=future,id=A)=>({user_id:id,tier:"PRO",active_until:until});
const policy=(capability,membership=null,old=null,ownerId=A)=>decideChartsCapability({
 ownerId,capability,membership,legacy:old,nowMs:now,
});

test("Free always sees source, stale, WAIT, Paper disclosures and basic risk",()=>{
 for(const capability of ["PUBLIC_MARKET_CONTEXT","DATA_TRUST_AND_WAIT","BASIC_RISK"]){
  assert.equal(CHARTS_CAPABILITY_MIN_PLAN[capability],"FREE");
  assert.equal(policy(capability).decision,"ALLOW");
  assert.equal(policy(capability,row("PRO","revoked"),legacy()).decision,"ALLOW");
 }
});
test("no session-funded membership means no Pro research or follow-up",()=>{
 for(const capability of ["SERVER_RESEARCH","SERVER_FOLLOWUP","RESEARCH_MEMORY",
   "PAPER_BOT_ADVANCED","SCANNER_AUTOMATION","STRATEGY_PROOF"]){
  assert.equal(policy(capability).decision,"PLAN_REQUIRED");
  assert.equal(policy(capability).requiredPlan,"PRO");
 }
});
test("Plus permits personal workflow but cannot unlock Pro",()=>{
 for(const feature of ["SAVED_RISK_BUDGET","PRIVATE_JOURNAL","BASIC_ALERTS"])
  assert.equal(policy(feature,row("PLUS")).decision,"ALLOW");
 for(const feature of ["SERVER_RESEARCH","SERVER_FOLLOWUP","RESEARCH_MEMORY"])
  assert.equal(policy(feature,row("PLUS")).decision,"PLAN_REQUIRED");
});
test("active Pro grants deep research without granting future Research API",()=>{
 for(const feature of ["SERVER_RESEARCH","SERVER_FOLLOWUP","RESEARCH_MEMORY"])
  assert.equal(policy(feature,row("PRO")).decision,"ALLOW");
 assert.equal(policy("RESEARCH_API_FUTURE",row("PRO")).decision,"PLAN_UNAVAILABLE");
 assert.equal(policy("RESEARCH_API_FUTURE",row("RESEARCH")).decision,"PLAN_UNAVAILABLE");
});
test("expired, malformed and future-unverified timestamps never authorize paid research",()=>{
 for(const expiry of [past,new Date(now).toISOString(),"invalid","",null,9999999999999]){
  assert.equal(policy("SERVER_RESEARCH",row("PRO","active",expiry)).decision,"PLAN_REQUIRED");
 }
 assert.equal(policy("SERVER_RESEARCH",row("PRO","pending")).decision,"PLAN_REQUIRED");
 assert.equal(policy("SERVER_RESEARCH",row("PRO","refunded")).decision,"PLAN_REQUIRED");
 assert.equal(policy("SERVER_RESEARCH",row("PRO","unknown")).decision,"PLAN_REQUIRED");
});
test("future term and future Research cannot inherit Pro from the legacy mirror",()=>{
 for(const active_from of [future,"invalid",null]){
  assert.equal(policy("SERVER_RESEARCH",{...row("PRO"),active_from},legacy()).decision,"PLAN_REQUIRED");
 }
 assert.equal(policy("SERVER_RESEARCH",{...row("PRO"),active_from:new Date(now).toISOString()},legacy()).decision,"ALLOW");
 assert.equal(policy("SERVER_RESEARCH",row("RESEARCH"),legacy()).decision,"PLAN_REQUIRED");
});
test("cancel at period end remains valid only through the paid term",()=>{
 assert.equal(policy("SERVER_RESEARCH",row("PRO","cancel_at_period_end")).decision,"ALLOW");
 assert.equal(policy("SERVER_RESEARCH",row("PRO","cancel_at_period_end",past)).decision,"PLAN_REQUIRED");
});
test("revoked membership overrides old Pro grant",()=>{
 assert.equal(policy("SERVER_RESEARCH",row("PRO","revoked"),legacy()).decision,"PLAN_REQUIRED");
 assert.equal(resolveChartsOwnerTier(A,row("PRO","revoked"),legacy(),now),"FREE");
});
test("legacy Pro remains valid when no current subscription exists",()=>{
 assert.equal(policy("SERVER_RESEARCH",null,legacy()).decision,"ALLOW");
 assert.equal(policy("SERVER_RESEARCH",row("PLUS"),legacy()).decision,"PLAN_REQUIRED");
 assert.equal(policy("SERVER_RESEARCH",row("PRO","active",past),legacy()).decision,"PLAN_REQUIRED");
 assert.equal(policy("SERVER_RESEARCH",null,legacy(past)).decision,"PLAN_REQUIRED");
 assert.equal(policy("SERVER_RESEARCH",null,{...legacy(),tier:"PLUS"}).decision,"PLAN_REQUIRED");
});
test("server records for owner B cannot authorize owner A",()=>{
 assert.equal(policy("SERVER_RESEARCH",row("PRO","active",future,B),legacy(future,B)).decision,"PLAN_REQUIRED");
 assert.equal(policy("SERVER_RESEARCH",null,legacy(future,B)).decision,"PLAN_REQUIRED");
 assert.equal(policy("SERVER_RESEARCH",row("PRO","active",future,A),null,B).decision,"PLAN_REQUIRED");
});
test("malformed payloads and unknown feature fail closed",()=>{
 assert.equal(policy("SERVER_RESEARCH",{"user_id":A,"plan_code":"PRO",
  "status":"active","active_until":null}).decision,"PLAN_REQUIRED");
 assert.equal(policy("SERVER_RESEARCH",["PRO"]).decision,"PLAN_REQUIRED");
 assert.equal(policy("SERVER_RESEARCH",null,{"tier":"PRO"}).decision,"PLAN_REQUIRED");
 assert.equal(policy("MADE_UP_FEATURE").decision,"PLAN_UNAVAILABLE");
 assert.equal(resolveChartsOwnerTier("abc",row("PRO"),legacy(),now),"FREE");
});
test("server gate reads two exact owner-scoped Charts tables; errors fail closed",()=>{
 const src=read("../src/lib/veto-charts-tier-access.server.ts");
 assert.match(src,/@tanstack\/react-start\/server-only/);
 assert.match(src,/chartsServiceReady\(\)/);
 assert.match(src,/vc_billing_memberships/);
 assert.match(src,/vc_entitlements/);
 assert.match(src,/\.eq\("user_id",ownerId\)/);
 assert.match(src,/if\(active\.error\|\|legacy\.error\)/);
 assert.match(src,/status:"UNAVAILABLE"/);
 assert.doesNotMatch(src,/localStorage|request\.json\(|priceFromClient|isAdmin|customClaims/);
});
test("Pro checks happen before expensive provider requests on both SSR routes",()=>{
 for(const [path,capability,providerCall] of [
  ["../src/routes/api.charts-research.ts","SERVER_RESEARCH","readV172OwnerServerResearch"],
  ["../src/routes/api.charts-followup.ts","SERVER_FOLLOWUP","readV175OwnerServerFollowup"],
 ]){
  const src=read(path);
  const gate=src.indexOf('checkChartsPaidCapability(user.id,"'+capability+'")');
  const call=src.lastIndexOf("const "+(capability==="SERVER_RESEARCH"?"response":"result")+"=await "+providerCall+"(");
  assert.ok(gate>=0&&call>gate,"missing pre-fetch gate "+path);
  assert.match(src,/code:"PLAN_REQUIRED"/);
  assert.match(src,/code:"MEMBERSHIP_UNAVAILABLE"/);
  assert.match(src,/requiredPlan:access\.requiredPlan/);
  assert.match(src,/},403\)/);
 }
});
test("V120 basic personal memory remains intact; only optional V176 is Pro gated",()=>{
 const src=read("../src/routes/api.charts-memory.ts");
 const basic=src.indexOf("await listProspectiveChartReceipts(user.id)");
 const gate=src.indexOf('checkChartsPaidCapability(user.id,"RESEARCH_MEMORY")');
 const extended=src.indexOf("await listV176OwnerMemory(user.id)");
 assert.ok(basic>=0&&gate>basic&&extended>gate);
 assert.match(src,/v176Access\?\.status!=="GRANTED"\?"PLAN_REQUIRED"/);
 assert.match(src,/receipts: result\.receipts/);
});
test("paid access requirements are readable in RU and EN, without removing Free safety",()=>{
 const research=read("../src/components/charts/veto-charts-v172-server-crosscheck.tsx");
 const follow=read("../src/components/charts/veto-charts-v175-server-followup.tsx");
 const memory=read("../src/components/charts/veto-charts-v176-decision-memory.tsx");
 assert.match(research,/PLAN_REQUIRED:.*requires Pro/);
 assert.match(research,/WAIT reasons stay free/);
 assert.match(follow,/PLAN_REQUIRED:[\s\S]*?requires active Pro/);
 assert.match(memory,/status:"PLAN_REQUIRED"/);
 assert.match(memory,/Basic decision history remains available/);
});
test("Research plan is not advertised as activated grant",()=>{
 const pkg=read("../src/domain/veto-charts-commerce.ts");
 assert.match(pkg,/RESEARCH:\s*\{[\s\S]*?available: false/);
 assert.equal(CHARTS_CAPABILITY_MIN_PLAN.RESEARCH_API_FUTURE,"RESEARCH");
 assert.equal(policy("RESEARCH_API_FUTURE",row("RESEARCH")).decision,"PLAN_UNAVAILABLE");
});


test("future Research checkout cannot be enabled by a merchant flag alone",()=>{
 const server=read("../src/lib/veto-charts-billing.server.ts");
 const catalogue=read("../src/domain/veto-charts-commerce.ts");
 assert.match(catalogue,/RESEARCH:\s*\{[\s\S]*?available: false/);
 assert.match(server,/!CHARTS_PLANS\.RESEARCH\.available\|\|env\("VETO_CHARTS_RESEARCH_ENABLED"\)!=="true"/);
 assert.match(server,/throw Error\("RESEARCH_NOT_LAUNCHED"\)/);
});


test("V183 source narrowing preserves Pro gate and prevents incomplete SSR success",()=>{
 const src=read("../src/routes/api.charts-research.ts");
 const gate=src.indexOf('checkChartsPaidCapability(user.id,"SERVER_RESEARCH")');
 const provider=src.indexOf("const response=await readV172OwnerServerResearch(user.id,instrumentId)");
 const validate=src.indexOf('if(!("view" in response)||!("sourceProof" in response)');
 const success=src.indexOf("return reply({ok:true,view:response.view");
 assert.ok(gate>=0&&provider>gate&&validate>provider&&success>validate);
 assert.match(src,/!\("prospectiveAnchor" in response\)\|\|!\("memoryRegistration" in response\)/);
 assert.match(src,/RESEARCH_RESPONSE_INVALID/);
 assert.match(src,/code:"PLAN_REQUIRED",requiredPlan:access\.requiredPlan/);
 assert.match(src,/code:"MEMBERSHIP_UNAVAILABLE"/);
});
test("V183 signed follow-up rejects unexpected response shapes and exact-key tampering",()=>{
 const src=read("../src/routes/api.charts-followup.ts");
 const gate=src.indexOf('checkChartsPaidCapability(user.id,"SERVER_FOLLOWUP")');
 const provider=src.indexOf("const result=await readV175OwnerServerFollowup(user.id,anchor)");
 const validate=src.indexOf('if(!("view" in result)||!("memoryCapture" in result))');
 const success=src.indexOf("return response({ok:true,view:result.view");
 assert.ok(gate>=0&&provider>gate&&validate>provider&&success>validate);
 assert.match(src,/Object\.hasOwn\(obj,"anchor"\)/);
 assert.match(src,/!obj\["anchor"\]\|\|typeof obj\["anchor"\]!=="object"/);
 assert.match(src,/return obj\["anchor"\]/);
 assert.match(src,/FOLLOWUP_RESPONSE_INVALID/);
 assert.match(src,/code:"PLAN_REQUIRED",requiredPlan:access\.requiredPlan/);
});
