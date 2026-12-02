function simulationProject(registry){
 const ids=["scenario","digital-twin","decision-replay","risk-budget","contagion","historical-parallels","evidence"];
 if(!Array.isArray(registry?.technologies))throw Error("SIMULATION_REGISTRY_INVALID");
 const dependencies=ids.map(id=>{const x=registry.technologies.find(t=>t.id===id);if(!x||x.executionAuthority!==false||!Array.isArray(x.evidence)||!x.evidence.length)throw Error("SIMULATION_DEPENDENCY_MISSING");return {id,evidence:x.evidence,status:x.upstreamStatus};});
 return {version:"matched-scenario-review-v1",status:"HOLD",dependencies,stages:["FROZEN_CONTEXT","MATCHED_BASELINE","SINGLE_DECLARED_INTERVENTION","COST_ADJUSTED_COMPARISON","SENSITIVITY","INDEPENDENT_REPLAY"],blockers:["CANONICAL_STRESS_ADAPTER_NOT_CONNECTED","INPUT_AND_OUTPUT_DIGESTS_NOT_RECOMPUTED","SCENARIO_MODEL_VALIDITY_NOT_ESTABLISHED","INDEPENDENT_REPLAY_NOT_VERIFIED"],observedSimulations:null,live:false,writeAuthority:false,executionAuthority:false,promotionAuthority:false};
}

function inspectSimulation(bundle){
 const exact=(x,k)=>!!x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(a=>Object.hasOwn(x,a));
 const id=x=>typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/.test(x);
 const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
 const stamp=x=>Number.isSafeInteger(x)&&x>=1000000000000&&x<=4102444800000;
 const money=x=>Number.isSafeInteger(x)&&Math.abs(x)<=1000000000000;
 const result=(state,reasons,summary=null)=>({state,reasons,summary,forecast:false,probability:null,causalIdentification:"NOT_ESTABLISHED",sourceAuthenticity:"NOT_VERIFIED",executionAuthority:false,promotionAuthority:false});
 if(!exact(bundle,["experimentId","contextDigest","methodDigest","cutoffMs","horizonMs","asOfMs","currency","interventionId","cases"])||!id(bundle.experimentId)||!hash(bundle.contextDigest)||!hash(bundle.methodDigest)||!id(bundle.interventionId)||![bundle.cutoffMs,bundle.horizonMs,bundle.asOfMs].every(stamp)||bundle.horizonMs<=bundle.cutoffMs||bundle.asOfMs<bundle.cutoffMs||bundle.currency!=="USD"||!Array.isArray(bundle.cases)||bundle.cases.length>100)return result("INVALID",["EXPERIMENT_SCOPE_INVALID"]);
 const keys=new Set(),receipts=new Set();let baseline=0,alternative=0,minDelta=null,maxDelta=null;
 for(const row of bundle.cases){
  if(!exact(row,["caseId","contextDigest","methodDigest","inputAvailableMs","commonInputDigest","baseline","alternative"])||!id(row.caseId)||keys.has(row.caseId)||row.contextDigest!==bundle.contextDigest||row.methodDigest!==bundle.methodDigest||!stamp(row.inputAvailableMs)||row.inputAvailableMs>bundle.cutoffMs||!hash(row.commonInputDigest))return result("INVALID",["CASE_LINEAGE_OR_CHRONOLOGY_INVALID"]);
  keys.add(row.caseId);
  for(const [v,kind] of [[row.baseline,"BASELINE"],[row.alternative,"ALTERNATIVE"]]){
   if(!exact(v,["kind","interventionId","commonInputDigest","outputDigest","grossPnlCents","feesCents","slippageCents","fundingCents","marginCostCents"])||v.kind!==kind||v.interventionId!==(kind==="BASELINE"?null:bundle.interventionId)||v.commonInputDigest!==row.commonInputDigest||!hash(v.outputDigest)||receipts.has(v.outputDigest)||![v.grossPnlCents,v.fundingCents,v.feesCents,v.slippageCents,v.marginCostCents].every(money)||[v.feesCents,v.slippageCents,v.marginCostCents].some(x=>x<0))return result("INVALID",["UNMATCHED_OR_INVALID_SCENARIO"]);
   receipts.add(v.outputDigest);
  }
  const net=v=>v.grossPnlCents+v.fundingCents-v.feesCents-v.slippageCents-v.marginCostCents;
  const a=net(row.baseline),b=net(row.alternative),d=b-a;baseline+=a;alternative+=b;minDelta=minDelta===null?d:Math.min(minDelta,d);maxDelta=maxDelta===null?d:Math.max(maxDelta,d);
 }
 const n=keys.size;
 const summary={cases:n,currency:"USD",baselineMeanNetCents:n?baseline/n:null,alternativeMeanNetCents:n?alternative/n:null,pairedMeanDeltaCents:n?(alternative-baseline)/n:null,minDeltaCents:minDelta,maxDeltaCents:maxDelta};
 return result(n?"REVIEW_REQUIRED":"INSUFFICIENT",["CONDITIONAL_DESCRIPTIVE_COMPARISON_ONLY","MATCHED_INPUTS_AND_INTERVENTION_NOT_INDEPENDENTLY_VERIFIED","MODEL_AND_REPLAY_VALIDATION_REQUIRED"],summary);
}

function renderSimulation(m,ru){
 const e=x=>String(x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 return '<nav><a href="/?lang='+(ru?"ru":"en")+'">'+(ru?"Обзор":"Overview")+'</a></nav><h1>Financial Simulation &amp; Counterfactual Intelligence</h1><p>HOLD · '+(ru?"Условное сравнение, не прогноз":"Conditional comparison, not a forecast")+'</p><section><h2>Research cycle</h2><p>'+m.stages.map(e).join(" → ")+'</p></section><div class="grid">'+m.dependencies.map(x=>'<section><h2>'+e(x.id)+'</h2>'+x.evidence.map(y=>'<p><code>'+e(y.path)+'</code> · '+e(y.revision)+'</p>').join("")+'</section>').join("")+'</div><h2>Blockers</h2>'+m.blockers.map(x=>'<p>'+e(x)+'</p>').join("");
}
export {simulationProject,inspectSimulation,renderSimulation};
