#!/usr/bin/env node
/**
 * VETO V123 / destructive-free QA for REAL two-account owner separation.
 *
 * Run manually against a disposable QA environment AFTER applying the
 * reviewed memory schema and creating one actual prospective receipt for
 * account A. No simulated success, no elevated service role, no writes.
 *
 * Required environment:
 *   VETO_EVIDENCE_QA_BASE_URL
 *   VETO_EVIDENCE_QA_OWNER_TOKEN
 *   VETO_EVIDENCE_QA_OTHER_TOKEN
 *   VETO_EVIDENCE_QA_RECEIPT_ID
 *
 * NEVER save JWTs into this repository or paste them into build logs.
 */
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const env=process.env;
const required=[
 "VETO_EVIDENCE_QA_BASE_URL","VETO_EVIDENCE_QA_OWNER_TOKEN",
 "VETO_EVIDENCE_QA_OTHER_TOKEN","VETO_EVIDENCE_QA_RECEIPT_ID",
];
function fail(label){
 console.error("V123 OWNER ISOLATION: FAIL — "+label);
 process.exitCode=1;
}
if(required.some(k=>!env[k])){
 fail("Required QA origin, two unrelated QA sessions and owner receipt ID are missing.");
 process.exit();
}
const receipt=env.VETO_EVIDENCE_QA_RECEIPT_ID;
const owner=env.VETO_EVIDENCE_QA_OWNER_TOKEN;
const other=env.VETO_EVIDENCE_QA_OTHER_TOKEN;
let origin;
try{
 const u=new URL(env.VETO_EVIDENCE_QA_BASE_URL);
 if(u.username||u.password||u.search||u.hash||u.pathname!=="/"||
   !((u.protocol==="https:")||
     (u.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(u.hostname))))
   throw Error("QA base URL must be an HTTPS origin or loopback HTTP origin");
 origin=u.origin;
}catch{
 fail("Invalid QA origin. Arbitrary paths, credentials, HTTP remote hosts are forbidden.");
 process.exit();
}
if(!uuid.test(receipt)||owner===other||
  owner==="undefined"||other==="undefined"){
 fail("Expected valid receipt UUID and two DISTINCT real session tokens.");
 process.exit();
}
const endpoint="/api/charts-decision-evidence?receiptId=";
const knownAbsent="00000000-0000-4000-8000-000000000000";
async function check(label,path,token,expectedStatus){
 const response=await fetch(origin+path,{
  method:"GET",redirect:"error",cache:"no-store",
  signal:AbortSignal.timeout(10_000),
  headers:{Accept:"application/json",...(token?{Authorization:"Bearer "+token}:{})},
 });
 const text=await response.text();
 if(text.length>64_000)throw Error(label+": unbounded response");
 let body;
 try{body=JSON.parse(text);}catch{throw Error(label+": malformed JSON response");}
 if(response.status!==expectedStatus)
  throw Error(label+": expected HTTP "+expectedStatus+", got "+response.status+
   (body?.code?" ("+String(body.code).slice(0,55)+")":""));
 if(!response.headers.get("cache-control")?.includes("no-store"))
  throw Error(label+": missing no-store");
 if(!response.headers.get("vary")?.toLowerCase().includes("authorization"))
  throw Error(label+": missing Authorization cache separation");
 if(expectedStatus===200){
  const data=body?.evidence;
  if(!body.ok||data?.receiptId!==receipt||data?.scope!=="OWNER_CHART_PROSPECTIVE_ONLY"||
    data?.authorizesTrade!==false||data?.independentlyAttested!==false||
    data?.institutionalLink?.state!=="NOT_CONNECTED")
    throw Error(label+": owner response failed strict evidence boundary");
  if("ownerId" in data||"owner_id" in data||"service_role" in data)
    throw Error(label+": privileged owner or service fields exposed");
 }else{
  if(body?.ok!==false||body?.evidence!==undefined||
     body?.ownerId!==undefined||body?.owner_id!==undefined)
    throw Error(label+": negative response leaked evidence");
 }
 console.log("PASS "+label+" (HTTP "+expectedStatus+")");
 return body;
}
try{
 await check("A reads its own exact receipt",endpoint+receipt,owner,200);
 await check("B cannot enumerate A receipt",endpoint+receipt,other,404);
 await check("No bearer token is rejected",endpoint+receipt,null,401);
 await check("Forged bearer is rejected",endpoint+receipt,"invalid.jwt.token",401);
 await check("Unrelated UUID is indistinguishable",endpoint+knownAbsent,owner,404);
 await check("Duplicate receipt query rejected",endpoint+receipt+"&receiptId="+receipt,owner,400);
 await check("Unexpected query parameter rejected",endpoint+receipt+"&owner_id=any",owner,400);
 await check("Malformed receipt ID rejected",endpoint+"../../private",owner,400);
 console.log("V123 OWNER ISOLATION: all read-only HTTP checks passed.");
}catch(error){
 // Never echo headers, request objects, JWT values or server response bodies.
 fail(error instanceof Error?error.message.slice(0,240):"Unknown QA failure.");
}
