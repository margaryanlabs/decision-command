const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const sha=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const bounded=x=>Number.isSafeInteger(x)&&x>=0&&x<=96;
const freeze=x=>{if(x&&typeof x==="object"&&!Object.isFrozen(x)){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;};
const blocked=reason=>({status:"BLOCKED",reason,page:null});
/** Trusted local projection only; not an authenticated browser or HTTP boundary. */
export function readHelixCommandPage(runtime,owner,{after=null,limit=8}={}){
 if(!runtime?.listJobs||!runtime?.inspect||!id(owner))return blocked("INVALID_COMMAND_QUERY");
 try{
  const page=runtime.listJobs(owner,{after,limit});if(page.status!=="READ")return blocked(page.reason??"INVENTORY_UNAVAILABLE");
  // Never relabel another owner’s inventory as the requested owner.
  if(page.ownerId!==owner)return blocked("INVENTORY_OWNER_MISMATCH");
  const counts={staged:0,queued:0,active:0,attention:0,terminal:0};
  const items=page.items.map(item=>{
   const x=runtime.inspect(owner,item.jobId),r=x.record;
   let diagnosis=item.diagnosis,result=null;
   const same=x.status===item.inspectionStatus&&(r?.headSha256??null)===item.stateHeadSha256&&
    (!r||(r.ownerId===owner&&r.jobId===item.jobId&&r.version===item.version&&r.state?.status===item.jobStatus));
   if(!same)diagnosis="REFRESH_REQUIRED";
   if(same&&x.status==="MATCHED"&&diagnosis==="TERMINAL"&&["COMPLETED","INCOMPLETE"].includes(r.state.status)){
    const receipt=r.events.at(-1)?.command.receipt,report=receipt?.report;
    if(sha(receipt?.receiptSha256)&&receipt.receiptSha256===r.state.lastReceiptSha256&&sha(receipt.reportSha256)&&report?.status===(r.state.status==="COMPLETED"?"COMPLETE":"INCOMPLETE")&&report?.classification==="SYNTHETIC_DEVELOPMENT_GRID_DIAGNOSTICS"&&bounded(report.expectedRuns)&&bounded(report.computedRuns)&&report.expectedRuns>0&&report.computedRuns<=report.expectedRuns&&(r.state.status!=="COMPLETED"||report.computedRuns===report.expectedRuns))result={classification:report.classification,status:report.status,expectedRuns:report.expectedRuns,computedRuns:report.computedRuns,reportSha256:receipt.reportSha256,receiptSha256:receipt.receiptSha256};
    else diagnosis="INTEGRITY_REVIEW_REQUIRED";
   }
   const bucket=diagnosis==="STAGED_EXPLICIT_CREATE_REQUIRED"?"staged":diagnosis==="QUEUED_EXPLICIT_DISPATCH_REQUIRED"?"queued":diagnosis==="LOCAL_SETTLEMENT_PENDING"?"active":diagnosis==="TERMINAL"?"terminal":"attention";
   counts[bucket]++;
   return {...item,diagnosis,result};
  });
  return freeze({status:"READ",page:{schema:"HELIX_COMMAND_PAGE_V1",source:"LOCAL_SYNTHETIC_RESEARCH",ownerId:owner,observedAt:page.observedAt,items,counts,nextCursor:page.nextCursor,countScope:"CURRENT_PAGE_ONLY",consistentSnapshot:false,authenticationVerified:false,validatedProfitability:false,holdoutAccessGranted:false,paperAuthorized:false,liveAuthorized:false}});
 }catch{return blocked("COMMAND_PROJECTION_FAILED");}
}
