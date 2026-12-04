#!/usr/bin/env node
/**
 * V176 actual built Nitro HTTP smoke, without authenticated user, database,
 * market source, payment, Paper or scheduled writes.
 *
 * Starts exactly .output/server/index.mjs in an isolated localhost process.
 * This checks runtime routing rather than regex assertions on TS source.
 */
import assert from "node:assert/strict";
import {spawn,spawnSync} from "node:child_process";
import {createServer} from "node:net";
import {once} from "node:events";

// A synthetic browser-safe key is sufficient to boot the SSR health path.
// Unauthenticated route tests never call Supabase or send bearer credentials.
const SYNTHETIC_QA_KEY="sb_publishable_V176SmokeSyntheticOnly000000000";
const CHARTS_ORIGIN="https://zomtqhwbkzvgbaxfzxvs.supabase.co";
// Render QA may supply the REAL PUBLIC Charts key; no private DB key,
// auth bearer, email or user data may ever be passed to this test.
const supplied=process.env["VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY"];
const useRealPublicKey=process.env["VETO_CHARTS_SUPABASE_URL"]===CHARTS_ORIGIN&&
 typeof supplied==="string"&&/^sb_publishable_[A-Za-z0-9_-]{12,}$/.test(supplied);
const PUBLIC_QA_KEY=useRealPublicKey?supplied:SYNTHETIC_QA_KEY;
for(const name of [
 "VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY", "VETO_CHARTS_SUPABASE_SECRET_KEY",
 "VETO_CHARTS_NOWPAYMENTS_API_KEY","VETO_CHARTS_NOWPAYMENTS_IPN_SECRET",
 "VETO_CHARTS_V176_CRON_SECRET_HEX",
]){
 assert.ok(!process.env[name],"No privileged credential permitted in synthetic SSR QA: "+name);
}
const port=await new Promise((resolve,reject)=>{
 const probe=createServer();
 probe.once("error",reject);
 probe.listen(0,"127.0.0.1",()=>{
  const addr=probe.address();
  if(!addr||typeof addr==="string")return reject(Error("QA_PORT_MISSING"));
  probe.close(error=>error?reject(error):resolve(addr.port));
 });
});
const origin="http://127.0.0.1:"+port;
const env={
 ...process.env,PORT:String(port),NITRO_PORT:String(port),
 HOST:"127.0.0.1",NITRO_HOST:"127.0.0.1",
 VETO_CHARTS_SUPABASE_URL:CHARTS_ORIGIN,
 VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY:PUBLIC_QA_KEY,
 VITE_VETO_CHARTS_SUPABASE_URL:CHARTS_ORIGIN,
 VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY:PUBLIC_QA_KEY,
 VETO_CHART_MEMORY_WRITE_ENABLED:"false",
 VETO_CHARTS_PAYMENTS_ENABLED:"false",
 VETO_CHARTS_V172_RESEARCH_READ_ENABLED:"false",
 VETO_CHARTS_V175_FOLLOWUP_ENABLED:"false",
 VETO_CHARTS_V176_MEMORY_WRITE_ENABLED:"false",
 VETO_CHARTS_V176_MEMORY_READ_ENABLED:"false",
 VETO_CHARTS_V176_MEMORY_SCHEMA_APPROVED:"false",
 VETO_CHARTS_V176_CRON_ENABLED:"false",
};
const child=spawn(process.execPath,[".output/server/index.mjs"],{
 cwd:process.cwd(),env,stdio:["ignore","pipe","pipe"],
});
let tail="",failedSpawn=null;
child.on("error",error=>{failedSpawn=error;});
for(const stream of [child.stdout,child.stderr])
 stream.on("data",part=>{tail=(tail+String(part)).slice(-1600);});
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const http=async(path,init={})=>{
 let response;
 try{
  response=await fetch(origin+path,{
   cache:"no-store",redirect:"error",signal:AbortSignal.timeout(7000),
   ...init,
  });
 }catch(error){
  const code=error?.cause?.code??error?.cause?.message??
    error?.name??"UNKNOWN_NETWORK_ERROR";
  throw Error("SSR_REQUEST_FAILED "+path+" "+String(code).slice(0,80));
 }
 const raw=await response.text();
 // Private JSON must be tiny; real chart SSR HTML can contain substantial
 // serialized shell markup. Do not mistake a valid page for a data leak.
 const maxChars=init.redirect==="follow"?2_000_000:50_000;
 assert.ok(raw.length<maxChars,"Bounded unauthenticated response "+path);
 return {response,raw};
};
const json=async(path,method="GET",body)=>{
 const {response,raw}=await http(path,{
  method,headers:body===undefined?{Accept:"application/json"}:
   {"Content-Type":"application/json",Accept:"application/json"},
  ...(body===undefined?{}:{body:JSON.stringify(body)}),
 });
 assert.match(response.headers.get("content-type")??"",/application\/json/,
  "Actual route "+path+" must be JSON, never a static HTML fallback");
 assert.match(response.headers.get("cache-control")??"",/no-store/);
 return {status:response.status,data:JSON.parse(raw),headers:response.headers};
};
try{
 let ready=false;
 for(let i=0;i<90;i++){
  if(failedSpawn||child.exitCode!==null)
   throw Error("NITRO_EXITED_BEFORE_READY");
  try{
   const h=await json("/api/charts-server-health");
   if(h.status===200){ready=true;break;}
  }catch{/* server still starting */}
  await pause(250);
 }
 assert.ok(ready,"Charts Nitro did not reach health 200");
 const health=await json("/api/charts-server-health");
 assert.equal(health.data.chartsIdentity,"CHARTS_ONLY");
 assert.equal(health.data.prospectiveWritesEnabled,false);
 assert.equal(health.data.memoryStore,"NOT_CONFIGURED");
 assert.equal(health.data.institutionalPrivateLink,"NOT_CONNECTED");
 assert.equal(health.data.authorizesTrade,false);
 console.log("PASS V176 Nitro health: consumer Charts only, no privileged memory or trade");

 for(const [path,method,body] of [
  ["/api/charts-memory","GET",undefined],
  ["/api/charts-research","POST",{instrumentId:"HYPERLIQUID:PERP:BTC"}],
  ["/api/charts-followup","POST",{anchor:{}}],
 ]){
  const r=await json(path,method,body);
  assert.equal(r.status,401,"Unauthorized Charts owner boundary "+path);
  assert.equal(r.data.code,"AUTH_REQUIRED");
  assert.notEqual(r.data.ok,true);
  assert.equal(r.data.view,undefined);
  assert.equal(r.data.receipts,undefined);
  assert.equal(r.data.memoryRegistration,undefined);
  console.log("PASS V176 Nitro unauthenticated owner API 401: "+path);
 }
 const cron=await json("/api/charts-memory-sweep","POST");
 assert.equal(cron.status,404);
 assert.equal(cron.data.code,"NOT_FOUND");
 console.log("PASS V176 Nitro scheduled source collector is inaccessible");

 for(const path of ["/veto-charts/","/account/"]){
  // HTML route normalization may issue a safe trailing-slash redirect.
  // API calls above retain redirect:"error" to prevent auth cross-origin.
  const {response,raw}=await http(path,{redirect:"follow"});
  assert.equal(new URL(response.url).origin,origin,
    "Charts HTML must never redirect to an external origin");
  assert.equal(response.status,200,"Real Charts SSR route "+path);
  assert.match(response.headers.get("content-type")??"",/text\/html/);
  assert.ok(raw.length>1000&&/VETO/i.test(raw),
    "No blank or error placeholder for "+path);
  console.log("PASS V176 Nitro SSR HTML: "+path);
 }
 console.log("PASS V176 actual Node Nitro HTTP smoke: 7 route checks, no writes or accounts");
}catch(error){
 console.error("FAIL V176 Nitro HTTP smoke:",
  error instanceof Error?error.message.slice(0,260):String(error).slice(0,260));
 if(child.exitCode!==null)console.error("Child exit code",child.exitCode);
 // Logs never include credential values or user payloads. Only the
 // final redacted server error helps separate crashes from HTTP failures.
 const safeTail=tail.replace(/sb_publishable_[A-Za-z0-9_-]+/g,"<public-key>");
 if(safeTail)console.error("Nitro diagnostic:",safeTail.slice(-800));
 process.exitCode=1;
}finally{
 if(child.exitCode===null){
  const stopped=once(child,"exit").catch(()=>{});
  child.kill("SIGTERM");
  await Promise.race([stopped,pause(1500)]);
  if(child.exitCode===null)child.kill("SIGKILL");
 }
}

if(process.exitCode!==1&&
   process.env["VETO_CHARTS_V176_PG_WASM_QA"]==="true"){
 // Opt-in disposable Postgres QA: install exact version into ephemeral
 // Render build node_modules ONLY. No package.json/lockfile mutations,
 // no Supabase/Render PG connection and no private credentials.
 const install=spawnSync("npm",[
  "install","--no-save","--no-package-lock","--ignore-scripts",
  "--no-audit","--no-fund","@electric-sql/pglite@0.5.16",
 ],{stdio:"inherit",timeout:90_000});
 if(install.error||install.status!==0){
  console.error("FAIL V176 disposable PG-WASM dependency installation");
  process.exitCode=1;
 }else{
  const qa=spawnSync(process.execPath,[
   "scripts/veto-charts-v176-pglite-postgres-qa.mjs",
  ],{stdio:"inherit",timeout:45_000});
  if(qa.error||qa.status!==0){
   console.error("FAIL V176 disposable PG-WASM review SQL execution");
   process.exitCode=1;
  }
 }
}
