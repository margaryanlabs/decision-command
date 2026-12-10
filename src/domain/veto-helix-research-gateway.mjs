import {createHelixReadProtection} from "./veto-helix-read-protection.mjs";
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const sha=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const nullable=(x,check)=>x===null||check(x);
const int=x=>Number.isSafeInteger(x)&&x>0;
const states=["QUEUED","RUNNING","STOPPING","COMPLETED","INCOMPLETE","FAILED","CANCELLED","TIMED_OUT","ORPHANED"];
const buckets={STAGED_EXPLICIT_CREATE_REQUIRED:"staged",QUEUED_EXPLICIT_DISPATCH_REQUIRED:"queued",LOCAL_SETTLEMENT_PENDING:"active",TERMINAL:"terminal",EXPIRED_LEASE_RECONCILE_REQUIRED:"attention",UNTRACKED_LEASE_WAIT_OR_RECONCILE:"attention",ORPHANED_NO_REPLAY:"attention",INTEGRITY_REVIEW_REQUIRED:"attention",REFRESH_REQUIRED:"attention"};
const headers={"Cache-Control":"private, no-store","Vary":"Authorization","X-Content-Type-Options":"nosniff"};
const reply=(code,status)=>Response.json({code},{status,headers});
function project(p,owner,after,limit){
 if(!p||p.schema!=="HELIX_COMMAND_PAGE_V1"||p.source!=="LOCAL_SYNTHETIC_RESEARCH"||p.ownerId!==owner||!int(p.observedAt)||p.countScope!=="CURRENT_PAGE_ONLY"||!["consistentSnapshot","authenticationVerified","validatedProfitability","holdoutAccessGranted","paperAuthorized","liveAuthorized"].every(k=>p[k]===false)||!Array.isArray(p.items)||p.items.length>limit)return null;
 const counts={staged:0,queued:0,active:0,attention:0,terminal:0},items=[];let prev=after??"";
 for(const x of p.items){
  if(!x||!id(x.jobId)||x.jobId<=prev||!Object.hasOwn(buckets,x.diagnosis)||!nullable(x.jobStatus,s=>states.includes(s))||!nullable(x.version,int)||!nullable(x.stateHeadSha256,sha)||!nullable(x.attempt,n=>int(n)&&n<=3)||!nullable(x.leaseUntil,int)||typeof x.localPending!=="boolean"||!["ABSENT","OBSERVED_ONLY","INTEGRITY_ERROR"].includes(x.evidenceStatus)||!nullable(x.evidenceSha256,sha)||x.retryAuthorized!==false)return null;
  // Reject internally contradictory evidence and job status, not just malformed fields.
  if((x.evidenceStatus==="OBSERVED_ONLY")!==sha(x.evidenceSha256))return null;
  if(x.evidenceStatus==="INTEGRITY_ERROR"&& !["INTEGRITY_REVIEW_REQUIRED","REFRESH_REQUIRED"].includes(x.diagnosis))return null;
  if(x.diagnosis==="STAGED_EXPLICIT_CREATE_REQUIRED"&&x.jobStatus!==null)return null;
  if(x.diagnosis==="QUEUED_EXPLICIT_DISPATCH_REQUIRED"&&x.jobStatus!=="QUEUED")return null;
  if(["LOCAL_SETTLEMENT_PENDING","EXPIRED_LEASE_RECONCILE_REQUIRED","UNTRACKED_LEASE_WAIT_OR_RECONCILE"].includes(x.diagnosis)&&!["RUNNING","STOPPING"].includes(x.jobStatus))return null;
  if(x.diagnosis==="LOCAL_SETTLEMENT_PENDING"&&!x.localPending)return null;
  if(x.diagnosis==="UNTRACKED_LEASE_WAIT_OR_RECONCILE"&&x.localPending)return null;
  if(x.diagnosis==="ORPHANED_NO_REPLAY"&&x.jobStatus!=="ORPHANED")return null;
  if(x.diagnosis==="TERMINAL"&&!["COMPLETED","INCOMPLETE","FAILED","CANCELLED","TIMED_OUT"].includes(x.jobStatus))return null;
  prev=x.jobId;counts[buckets[x.diagnosis]]++;
  let result=null;
  if(x.result!==null){const r=x.result;if(!r||x.diagnosis!=="TERMINAL"||!["COMPLETED","INCOMPLETE"].includes(x.jobStatus)||r.classification!=="SYNTHETIC_DEVELOPMENT_GRID_DIAGNOSTICS"||r.status!==(x.jobStatus==="COMPLETED"?"COMPLETE":"INCOMPLETE")||!int(r.expectedRuns)||r.expectedRuns>96||!Number.isSafeInteger(r.computedRuns)||r.computedRuns<0||r.computedRuns>r.expectedRuns||(x.jobStatus==="COMPLETED"&&r.computedRuns!==r.expectedRuns)||!sha(r.reportSha256)||!sha(r.receiptSha256))return null;result={classification:r.classification,status:r.status,expectedRuns:r.expectedRuns,computedRuns:r.computedRuns,reportSha256:r.reportSha256,receiptSha256:r.receiptSha256};}
  items.push({jobId:x.jobId,jobStatus:x.jobStatus,version:x.version,stateHeadSha256:x.stateHeadSha256,attempt:x.attempt,leaseUntil:x.leaseUntil,localPending:x.localPending,diagnosis:x.diagnosis,evidenceStatus:x.evidenceStatus,evidenceSha256:x.evidenceSha256,result,retryAuthorized:false});
 }
 if(p.nextCursor!==null&&(items.length!==limit||p.nextCursor!==prev))return null;
 return {schema:"HELIX_GATEWAY_PAGE_V1",source:p.source,ownerId:owner,observedAt:p.observedAt,items,counts,nextCursor:p.nextCursor,countScope:"CURRENT_PAGE_ONLY",consistentSnapshot:false,requestOwnerVerified:true,validatedProfitability:false,holdoutAccessGranted:false,paperAuthorized:false,liveAuthorized:false};
}
/** Unmounted HTTP handler. Only trusted server composition may provide dependencies. */
export function createHelixResearchGateway({enabled=false,verifyUser,allowedOwners=[],readPage,protectionOptions}={}){
 const protection=createHelixReadProtection(protectionOptions);
 const allowed=new Set(Array.isArray(allowedOwners)?allowedOwners.filter(uuid):[]);
 return async request=>{
  if(enabled!==true||typeof verifyUser!=="function"||typeof readPage!=="function"||!allowed.size)return reply("UNAVAILABLE",404);
  if(request.method!=="GET")return new Response(null,{status:405,headers:{...headers,Allow:"GET"}});
  return protection.run(request,async({signal,admitOwner})=>{try{
   const url=new URL(request.url);if(url.search.length>512||[...url.searchParams.keys()].some(k=>!['after','limit'].includes(k))||['after','limit'].some(k=>url.searchParams.getAll(k).length>1))return reply("INVALID_QUERY",400);
   const after=url.searchParams.get('after'),raw=url.searchParams.get('limit')??'8';if((after!==null&&!id(after))||!/^([1-9]|1[0-6])$/.test(raw))return reply("INVALID_QUERY",400);
   const auth=request.headers.get('authorization')??'';if(auth.length>8192||!/^Bearer [^\s,]+$/.test(auth))return reply("AUTH_REQUIRED",401);
   const user=await verifyUser(new Request(request,{signal}));if(signal.aborted)return reply("REQUEST_ABORTED",408);if(!uuid(user?.id))return reply("AUTH_REQUIRED",401);
   if(!allowed.has(user.id))return reply("OWNER_NOT_ADMITTED",403);
   const limited=admitOwner(user.id);if(limited)return limited;
   const limit=Number(raw),data=await readPage(user.id,{after,limit,signal});
   if(signal.aborted)return reply("REQUEST_ABORTED",408);
   if(data?.status!=="READ")return reply("SOURCE_UNAVAILABLE",503);
   const page=project(data.page,user.id,after,limit);if(!page)return reply("SOURCE_INVALID",503);
   return Response.json({status:"READ",page},{headers});
  }catch{return reply("UNAVAILABLE",503);}});
 };
}
