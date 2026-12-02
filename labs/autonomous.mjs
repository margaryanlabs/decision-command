import {reviewProposal} from "./science.mjs";
function researchProject(registry,science){
 const ids=["research-council","learning-loop","hypothesis-book","finance-benchmark","challenge","evidence","model-gateway"];
 if(!Array.isArray(registry?.technologies)||!Array.isArray(science?.protocol?.requiredFields)||science.executionAuthority!==false)throw Error("AUTONOMY_REGISTRY_INVALID");
 const dependencies=ids.map(id=>{const x=registry.technologies.find(t=>t.id===id);if(!x||x.executionAuthority!==false||!Array.isArray(x.evidence)||!x.evidence.length)throw Error("AUTONOMY_DEPENDENCY_MISSING");return {id,evidence:x.evidence,status:x.upstreamStatus};});
 return {version:"autonomous-research-planning-v1",status:"HOLD",dependencies,phases:["DISCOVER","PREREGISTER","REPLAY","CHALLENGE","VALIDATE","ARCHIVE"],requiredFields:[...science.protocol.requiredFields],blockers:["CANONICAL_COUNCIL_ADAPTER_NOT_CONNECTED","APPROVED_MODEL_GATEWAY_NOT_VERIFIED","DURABLE_JOB_AND_BUDGET_LEDGER_NOT_CONFIGURED","INDEPENDENT_REVIEW_NOT_VERIFIED"],observedRuns:null,scheduledJobs:0,externalCalls:0,live:false,writeAuthority:false,executionAuthority:false,promotionAuthority:false};
}

function planResearch(model,input,review){
 const exact=(x,k)=>!!x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(a=>Object.hasOwn(x,a));
 const id=x=>typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/.test(x);
 const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
 const stamp=x=>Number.isSafeInteger(x)&&x>=1000000000000&&x<=4102444800000;
 const text=x=>typeof x==="string"&&x.trim().length>0&&x.length<=4000;
 const out=(state,reasons,queue=[])=>({state,reasons,queue,externalCalls:0,estimatedExternalSpendUsd:0,scheduled:false,executionAuthority:false,promotionAuthority:false,writeAuthority:false});
 if(!exact(input,["asOfMs","deadlineMs","maxCandidates","maxSteps","budgetCents","candidates"])||!stamp(input.asOfMs)||!stamp(input.deadlineMs)||input.deadlineMs<=input.asOfMs||input.deadlineMs-input.asOfMs>7*86400000||!Number.isSafeInteger(input.maxCandidates)||input.maxCandidates<1||input.maxCandidates>20||!Number.isSafeInteger(input.maxSteps)||input.maxSteps<1||input.maxSteps>120||input.budgetCents!==0||!Array.isArray(input.candidates)||input.candidates.length>input.maxCandidates)return out("INVALID",["SCOPE_OR_ZERO_SPEND_BUDGET_INVALID"]);
 const ids=new Set(),hashes=new Set(),queue=[];let steps=0;
 for(const c of input.candidates){
  if(!exact(c,["candidateId","origin","observedMs","availableMs","evidenceDigest","proposal"])||!id(c.candidateId)||ids.has(c.candidateId)||!["EVIDENCE_GAP","CONTRADICTION","FAILED_EXPERIMENT","REGIME_CHANGE"].includes(c.origin)||!stamp(c.observedMs)||!stamp(c.availableMs)||c.observedMs>c.availableMs||c.availableMs>input.asOfMs||!hash(c.evidenceDigest)||hashes.has(c.evidenceDigest)||!c.proposal||typeof c.proposal!=="object"||Array.isArray(c.proposal))return out("INVALID",["CANDIDATE_IDENTITY_OR_CHRONOLOGY_INVALID"]);
  ids.add(c.candidateId);hashes.add(c.evidenceDigest);
  const p=c.proposal,allowed=model.requiredFields;
  if(Object.keys(p).some(k=>!allowed.includes(k)))return out("INVALID",["PROPOSAL_FIELD_NOT_ALLOWED"]);
  for(const [k,v] of Object.entries(p)){
   if(k==="datasetIds"){if(!Array.isArray(v)||v.length<1||v.length>32||!v.every(id)||new Set(v).size!==v.length)return out("INVALID",["DATASET_SCOPE_INVALID"]);}
   else if(k==="sampleSize"){if(!Number.isSafeInteger(v)||v<1||v>10000000)return out("INVALID",["SAMPLE_SIZE_INVALID"]);}
   else if(k==="sealedProtocolHash"){if(!hash(v))return out("INVALID",["PROTOCOL_DIGEST_INVALID"]);}
   else if(!text(v))return out("INVALID",["PROPOSAL_VALUE_INVALID"]);
  }
  const gate=review({protocol:{requiredFields:allowed}},p);
  if(gate.executionAuthority!==false||gate.promotionAuthority!==false||gate.state!=="HOLD"||!Array.isArray(gate.missing))return out("INVALID",["CANONICAL_PROTOCOL_GATE_INVALID"]);
  const tasks=gate.missing.length?["COMPLETE_PREREGISTRATION"]:["VERIFY_PROTOCOL_AND_RIGHTS","INDEPENDENT_REPLAY_REVIEW","CHALLENGE_REVIEW","ARCHIVE_REVIEW"];
  if(steps+tasks.length>input.maxSteps)return out("HOLD",["STEP_LIMIT_EXCEEDED"]);
  steps+=tasks.length;
  queue.push({candidateId:c.candidateId,origin:c.origin,state:"HOLD",missing:gate.missing,tasks,executionAuthority:false});
 }
 const priority={CONTRADICTION:0,FAILED_EXPERIMENT:1,EVIDENCE_GAP:2,REGIME_CHANGE:3};
 queue.sort((a,b)=>priority[a.origin]-priority[b.origin]||(a.candidateId<b.candidateId?-1:a.candidateId>b.candidateId?1:0));
 return out(queue.length?"REVIEW_REQUIRED":"INSUFFICIENT",["PLAN_ONLY","NO_PROVIDER_OR_SCHEDULER_CONNECTED","INDEPENDENT_APPROVAL_REQUIRED"],queue);
}

function renderResearch(m,ru){
 const e=x=>String(x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 return '<nav><a href="/?lang='+(ru?"ru":"en")+'">'+(ru?"Обзор":"Overview")+'</a></nav><h1>Autonomous Research Intelligence</h1><p>HOLD · '+(ru?"Планирование без автономного запуска и расходов":"Planning only; no autonomous runs or spend")+'</p><section><h2>'+ (ru?"Исследовательский цикл":"Research cycle")+'</h2><p>'+m.phases.map(e).join(" → ")+'</p><p>'+m.requiredFields.map(e).join(" · ")+'</p></section><div class="grid">'+m.dependencies.map(x=>'<section><h2>'+e(x.id)+'</h2>'+x.evidence.map(y=>'<p><code>'+e(y.path)+'</code> · '+e(y.revision)+'</p>').join("")+'</section>').join("")+'</div><h2>Blockers</h2>'+m.blockers.map(x=>'<p>'+e(x)+'</p>').join("");
}
function planResearchQueue(model,input){return planResearch(model,input,reviewProposal)}
export {researchProject,planResearchQueue,renderResearch};
