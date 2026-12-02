function edgeProject(registry){
 const ids=["strategy-lab","helix-quant","hypothesis-book","regime","decision-memory","evidence"];
 if(!Array.isArray(registry?.technologies))throw Error("EDGE_REGISTRY_INVALID");
 const dependencies=ids.map(id=>{const x=registry.technologies.find(t=>t.id===id);if(!x||x.executionAuthority!==false||!Array.isArray(x.evidence)||!x.evidence.length)throw Error("EDGE_DEPENDENCY_MISSING");return {id,evidence:x.evidence,status:x.upstreamStatus};});
 return {version:"edge-discovery-review-v1",status:"HOLD",dependencies,stages:["PREREGISTER","FROZEN_COHORT","WALK_FORWARD","NET_COSTS","MATCHED_CONTROL","STRESS","INDEPENDENT_REPLAY"],blockers:["CANONICAL_STRATEGY_ADAPTER_NOT_CONNECTED","PREREGISTRATION_AUTHENTICITY_NOT_VERIFIED","DEPENDENCE_AND_MULTIPLE_TESTING_NOT_EVALUATED","INDEPENDENT_REPLAY_NOT_VERIFIED"],metrics:null,live:false,writeAuthority:false,executionAuthority:false,promotionAuthority:false};
}

function reviewEdgeCohort(plan,rows){
 const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
 const id=x=>typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/.test(x);
 const time=x=>Number.isSafeInteger(x)&&x>=1000000000000&&x<=4102444800000;
 const bps=x=>typeof x==="number"&&Number.isFinite(x)&&Math.abs(x)<=1000000;
 const cost=x=>bps(x)&&x>=0;
 const exact=(x,k)=>!!x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(a=>Object.hasOwn(x,a));
 const result=(state,reasons,metrics=null)=>({state,reasons,metrics,edgeEstablished:false,statisticalInference:"NOT_PERFORMED",preregistrationAuthenticity:"NOT_VERIFIED",executionAuthority:false,promotionAuthority:false});
 if(!exact(plan,["hypothesisId","protocolDigest","frozenAtMs","trainingEndMs","testStartMs","testEndMs","asOfMs","minCases","scheduled","stressCostMultiplier"])||!id(plan.hypothesisId)||!hash(plan.protocolDigest)||![plan.frozenAtMs,plan.trainingEndMs,plan.testStartMs,plan.testEndMs,plan.asOfMs].every(time)||!(plan.trainingEndMs<=plan.frozenAtMs&&plan.frozenAtMs<plan.testStartMs&&plan.testStartMs<plan.testEndMs&&plan.testEndMs<=plan.asOfMs)||!Number.isSafeInteger(plan.minCases)||plan.minCases<2||!Array.isArray(plan.scheduled)||plan.scheduled.length<plan.minCases||plan.scheduled.length>5000||!Number.isFinite(plan.stressCostMultiplier)||plan.stressCostMultiplier<1||plan.stressCostMultiplier>10)return result("INVALID",["PLAN_INVALID"]);
 const schedule=new Map();let lastEnd=plan.testStartMs;
 for(const s of plan.scheduled){if(!exact(s,["caseId","originMs","endMs"])||!id(s.caseId)||schedule.has(s.caseId)||!time(s.originMs)||!time(s.endMs)||s.originMs<lastEnd||s.endMs<=s.originMs||s.endMs>plan.testEndMs)return result("INVALID",["SCHEDULE_OVERLAP_OR_INVALID"]);schedule.set(s.caseId,s);lastEnd=s.endMs;}
 if(!Array.isArray(rows)||rows.length>schedule.size)return result("INVALID",["COHORT_INVALID"]);
 const seen=new Set(),artifacts=new Set();let candidate=0,control=0,stress=0,wins=0;
 for(const r of rows){
  if(!exact(r,["caseId","protocolDigest","decisionAvailableMs","outcomeAvailableMs","artifactDigest","candidateGrossBps","candidateFeesBps","candidateSlippageBps","candidateFundingBps","controlGrossBps","controlFeesBps","controlSlippageBps","controlFundingBps"])||!schedule.has(r.caseId)||seen.has(r.caseId)||r.protocolDigest!==plan.protocolDigest||!hash(r.artifactDigest)||artifacts.has(r.artifactDigest))return result("INVALID",["CASE_IDENTITY_OR_PROTOCOL_INVALID"]);
  const s=schedule.get(r.caseId);
  if(!time(r.decisionAvailableMs)||!time(r.outcomeAvailableMs)||r.decisionAvailableMs> s.originMs||r.decisionAvailableMs<plan.frozenAtMs||r.outcomeAvailableMs<s.endMs||r.outcomeAvailableMs>plan.asOfMs)return result("INVALID",["POINT_IN_TIME_VIOLATION"]);
  if(![r.candidateGrossBps,r.controlGrossBps,r.candidateFundingBps,r.controlFundingBps].every(bps)||![r.candidateFeesBps,r.candidateSlippageBps,r.controlFeesBps,r.controlSlippageBps].every(cost))return result("INVALID",["RETURN_OR_COST_INVALID"]);
  seen.add(r.caseId);artifacts.add(r.artifactDigest);
  const c=r.candidateGrossBps+r.candidateFundingBps-r.candidateFeesBps-r.candidateSlippageBps;
  const k=r.controlGrossBps+r.controlFundingBps-r.controlFeesBps-r.controlSlippageBps;
  candidate+=c;control+=k;stress+=r.candidateGrossBps+r.candidateFundingBps-plan.stressCostMultiplier*(r.candidateFeesBps+r.candidateSlippageBps);if(c>0)wins++;
 }
 const n=seen.size,metrics={scheduled:schedule.size,resolved:n,missing:schedule.size-n,coverage:n/schedule.size,candidateMeanNetBps:n?candidate/n:null,controlMeanNetBps:n?control/n:null,pairedMeanDeltaBps:n?(candidate-control)/n:null,candidateStressMeanNetBps:n?stress/n:null,positiveNetCases:wins};
 if(n!==schedule.size||n<plan.minCases)return result("INSUFFICIENT",["INCOMPLETE_FROZEN_COHORT"],metrics);
 if(candidate<=0||candidate<=control||stress<=0)return result("SCREEN_REJECTED",["NET_OR_CONTROL_OR_STRESS_SCREEN_FAILED"],metrics);
 return result("REVIEW_REQUIRED",["DESCRIPTIVE_ONLY","INDEPENDENT_REPLAY_REQUIRED","DEPENDENCE_AND_MULTIPLE_TESTING_REQUIRED","SOURCE_AND_PREREGISTRATION_AUTHENTICITY_REQUIRED"],metrics);
}

function renderEdge(m,ru){
 const e=x=>String(x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 return '<nav><a href="/?lang='+(ru?"ru":"en")+'">'+(ru?"Обзор":"Overview")+'</a></nav><h1>Financial Edge Discovery</h1><p>HOLD · '+(ru?"Преимущество не доказано":"No established edge")+'</p><section><h2>'+ (ru?"Исследовательский цикл":"Research cycle")+'</h2><p>'+m.stages.map(e).join(" → ")+'</p></section><div class="grid">'+m.dependencies.map(x=>'<section><h2>'+e(x.id)+'</h2>'+x.evidence.map(y=>'<p><code>'+e(y.path)+'</code> · '+e(y.revision)+'</p>').join("")+'</section>').join("")+'</div><h2>Blockers</h2>'+m.blockers.map(x=>'<p>'+e(x)+'</p>').join("");
}
export {edgeProject,reviewEdgeCohort,renderEdge};
