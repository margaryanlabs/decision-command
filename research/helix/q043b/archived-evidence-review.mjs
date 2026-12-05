// Q036F archived evidence adapter, not a live admission engine.
// Caller must independently verify receipt blobs. Cannot grant trading or holdout authority.
export function reviewArchivedEvidence(input){
 const deny=reason=>({status:"INVALID_EVIDENCE",reason,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false,holdoutActivated:false});
 const {concentration:c,costs:k,regimes:r,registry:g,readiness:d,original:o}=input??{};
 if(!c||!k||!r||!g||!d||!o)return deny("MISSING_RECEIPT");
 if(c.classification!=="Q043B_CONCENTRATION_FIREWALL_DIAGNOSTIC_ONLY"||k.classification!=="Q043B_COST_RESILIENCE_DIAGNOSTIC_ONLY"||r.classification!=="Q043B_PREDECISION_REGIME_COVERAGE_ONLY"||g.classification!=="Q043A_SOURCE_RECOVERY_AUDIT_BLOCKED_REAL_CAPTURE"||d.classification!=="Q040C_RUNTIME_READINESS_BLOCKED_FORWARD_WINDOW_WITHDRAWN_PRESTART"||o.classification!=="Q036F_DEVELOPMENT_SCREEN_REJECTED")return deny("CLASSIFICATION");
 if([c,k,r,g,d,o].some(x=>x.holdoutActivated!==false||["alphaAuthorized","paperAuthorized","liveAuthorized","executionAuthorized"].some(p=>p in x&&x[p]!==false)))return deny("AUTHORITY_CONFLICT");
 const archived=["01bce4f713b39408d135e7f1aed0b654c5d69924","b9b3d2bdb05fb7abe8085fe4834923ed36015cbb"];
 if(JSON.stringify(c.sourceBlobs)!==JSON.stringify(archived)||JSON.stringify(k.sourceBlobs)!==JSON.stringify(archived)||JSON.stringify(r.sourceBlobs)!==JSON.stringify(["4f045de405b03f5afbd9dc7d8075d311012ed70e",...archived])||JSON.stringify(o.yearReceipts?.map(x=>x.blob))!==JSON.stringify(archived))return deny("SOURCE_LINEAGE");
 if(!Array.isArray(c.scenarios)||c.scenarios.length!==4||!Array.isArray(k.diagnostics)||k.diagnostics.length!==10||!Array.isArray(o.gates)||o.gates.length!==4||!Array.isArray(r.result?.coverage)||r.result.coverage.length!==5)return deny("SCOPE");
 if(r.result.scheduled!==186||r.result.active!==20||r.result.activeGroups!==15||r.result.groups!==62||r.result.status!=="COVERAGE_DIAGNOSTIC_ONLY")return deny("REGIME_SCOPE");
 if(r.result.coverage.some(x=>!x||![x.scheduled,x.active,x.groups,x.activeGroups].every(v=>Number.isSafeInteger(v)&&v>=0)||x.active>x.scheduled||x.activeGroups>x.groups)||["scheduled","active","groups","activeGroups"].some(p=>r.result.coverage.reduce((s,x)=>s+x[p],0)!==r.result[p]))return deny("REGIME_COUNTS");
 const windows=["2025/H1","2025/H2","2026/W1","2026/W2"],scopes=["pooled",...windows];
 const costs=["archived_10","archived_25","hypothetical_10_plus_5","hypothetical_25_plus_10"];
 for(const clock of ["actual","nominal"]){
  for(const cost of [10,25]){
   const hits=c.scenarios.filter(x=>x.clock===clock&&x.cost===cost),old=o.gates.filter(x=>x.clock===clock&&x.cost===cost);
   if(hits.length!==1||old.length!==1||hits[0].metrics?.n!==186||hits[0].metrics?.activeGroups!==15||!Number.isFinite(hits[0].metrics?.netBps)||!hits[0].checks||["capacity","positiveNet","concentration","trimmed","regime"].some(p=>typeof hits[0].checks[p]!=="boolean")||["activeTotal","activeGroups","eachWindow","robustAgainstBTC","robustAgainstCash"].some(p=>typeof old[0][p]!=="boolean"))return deny("SCENARIO_COVERAGE");
   const pool=k.diagnostics.filter(x=>x.clock===clock&&x.scope==="pooled");
   const match=pool[0]?.results?.filter(x=>x.name==="archived_"+cost);
   if(pool.length!==1||match?.length!==1||!Number.isFinite(match[0].netBps)||Math.abs(match[0].netBps-hits[0].metrics.netBps)>1e-8)return deny("COST_RECONCILIATION");
  }
  for(const scope of scopes){const hits=k.diagnostics.filter(x=>x.clock===clock&&x.scope===scope);if(hits.length!==1||!Array.isArray(hits[0].results)||hits[0].results.length!==4||costs.some(name=>hits[0].results.filter(x=>x.name===name&&Number.isFinite(x.netBps)&&x.positive===(x.netBps>0)).length!==1))return deny("COST_SCOPE");}
 }
 const checks={
  originalDevelopmentScreen:false,
  concentration:c.scenarios.every(x=>x.status==="DIAGNOSTIC_PASS_ONLY"&&Object.values(x.checks).every(v=>v===true)),
  costEveryWindow:k.diagnostics.every(x=>x.results.every(s=>s.positive===true)),
  regimeCoverageDescriptiveOnly:true,
  independentReplication:false,
  completeRegistry:false,
  synchronizedCapture:false,
  nativeFullCI:false
 };
 const reasons=["ORIGINAL_REJECTION_RETAINED","NO_INDEPENDENT_REPLICATION","REGISTRY_Q025_Q033_UNRESOLVED","REAL_SYNCHRONIZED_CAPTURE_UNVERIFIED","FULL_CI_UNVERIFIED"];
 if(!checks.concentration)reasons.push("CONCENTRATION_OR_ROBUSTNESS_FAILED");
 if(!checks.costEveryWindow)reasons.push("COST_STRESS_FAILED_IN_WINDOW");
 return {status:"REJECTED_DEVELOPMENT_RESEARCH_ONLY",strategy:"Q036F",checks,reasons,replicationStatus:"NOT_PERFORMED",historicalScope:{scheduled:186,active:20,activeGroups:15},alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false,holdoutActivated:false};
}
