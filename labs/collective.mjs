function collectiveProject(registry){
 const ids=["research-council","challenge","evidence","model-gateway","hypothesis-book","finance-benchmark","learning-loop"];
 if(!Array.isArray(registry?.technologies))throw Error("COLLECTIVE_REGISTRY_INVALID");
 const dependencies=ids.map(id=>{const x=registry.technologies.find(t=>t.id===id);if(!x||x.executionAuthority!==false||!Array.isArray(x.evidence)||!x.evidence.length)throw Error("COLLECTIVE_DEPENDENCY_MISSING");return {id,evidence:x.evidence,status:x.upstreamStatus};});
 return {version:"collective-financial-review-v1",status:"HOLD",dependencies,stages:["FROZEN_CLAIM","SPECIALIST_REVIEWS","CHALLENGER","DISSENT_PRESERVATION","EVIDENCE_VERIFICATION","INDEPENDENT_REVIEW"],blockers:["CANONICAL_COUNCIL_ADAPTER_NOT_CONNECTED","STRUCTURED_ASSESSMENTS_NOT_AUTHENTICATED","MODEL_AND_SOURCE_INDEPENDENCE_NOT_VERIFIED","CALIBRATION_AND_SINGLE_AGENT_BENCHMARK_NOT_RUN"],observedReviews:null,externalCalls:0,live:false,writeAuthority:false,executionAuthority:false,promotionAuthority:false};
}

function inspectCollectiveReview(bundle){
 const exact=(x,k)=>!!x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(a=>Object.hasOwn(x,a));
 const id=x=>typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/.test(x);
 const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
 const stamp=x=>Number.isSafeInteger(x)&&x>=1000000000000&&x<=4102444800000;
 const roles=["analyst","investment","digital_assets","portfolio_risk","commodities","geopolitics","equities","challenger"];
 const result=(state,reasons,summary=null,dissent=[])=>({state,reasons,summary,dissent,claimTruth:"NOT_ESTABLISHED",independence:"NOT_VERIFIED",calibration:"NOT_ESTABLISHED",executionAuthority:false,promotionAuthority:false});
 if(!exact(bundle,["claimId","claimDigest","contextDigest","cutoffMs","reviewAsOfMs","expectedRoles","reviews"])||!id(bundle.claimId)||!hash(bundle.claimDigest)||!hash(bundle.contextDigest)||!stamp(bundle.cutoffMs)||!stamp(bundle.reviewAsOfMs)||bundle.reviewAsOfMs<bundle.cutoffMs||!Array.isArray(bundle.expectedRoles)||bundle.expectedRoles.length<2||bundle.expectedRoles.length>roles.length||new Set(bundle.expectedRoles).size!==bundle.expectedRoles.length||!bundle.expectedRoles.every(r=>roles.includes(r))||!bundle.expectedRoles.includes("challenger")||!Array.isArray(bundle.reviews)||bundle.reviews.length>bundle.expectedRoles.length)return result("INVALID",["REVIEW_SCOPE_INVALID"]);
 const seen=new Set(),responses=new Set(),families=new Set(),supportingFamilies=new Set(),evidence=new Set(),dissent=[];let support=0,oppose=0,abstain=0,unavailable=0;
 for(const r of bundle.reviews){
  if(!exact(r,["role","claimDigest","contextDigest","modelFamily","responseId","completedMs","status","stance","evidenceDigests","reasonCodes"])||!bundle.expectedRoles.includes(r.role)||seen.has(r.role)||r.claimDigest!==bundle.claimDigest||r.contextDigest!==bundle.contextDigest||!["COMPLETED","UNAVAILABLE"].includes(r.status)||!Array.isArray(r.evidenceDigests)||r.evidenceDigests.length>32||!r.evidenceDigests.every(hash)||new Set(r.evidenceDigests).size!==r.evidenceDigests.length||!Array.isArray(r.reasonCodes)||r.reasonCodes.length>16||!r.reasonCodes.every(id)||new Set(r.reasonCodes).size!==r.reasonCodes.length)return result("INVALID",["REVIEW_LINEAGE_OR_SCHEMA_INVALID"]);
  seen.add(r.role);
  if(r.status==="UNAVAILABLE"){
   if(r.modelFamily!==null||r.responseId!==null||r.completedMs!==null||r.stance!==null||r.evidenceDigests.length!==0||r.reasonCodes.length===0)return result("INVALID",["UNAVAILABLE_REVIEW_INVALID"]);
   unavailable++;continue;
  }
  if(!id(r.modelFamily)||!id(r.responseId)||responses.has(r.responseId)||!stamp(r.completedMs)||r.completedMs<bundle.cutoffMs||r.completedMs>bundle.reviewAsOfMs||!["SUPPORT","OPPOSE","ABSTAIN"].includes(r.stance)||r.reasonCodes.length===0||(r.stance!=="ABSTAIN"&&r.evidenceDigests.length===0))return result("INVALID",["COMPLETED_REVIEW_INVALID"]);
  responses.add(r.responseId);families.add(r.modelFamily);for(const d of r.evidenceDigests)evidence.add(d);
  if(r.stance==="SUPPORT"){support++;supportingFamilies.add(r.modelFamily);}
  if(r.stance==="OPPOSE"){oppose++;dissent.push({role:r.role,modelFamily:r.modelFamily,responseId:r.responseId,evidenceDigests:[...r.evidenceDigests],reasonCodes:[...r.reasonCodes]});}
  if(r.stance==="ABSTAIN")abstain++;
 }
 const missing=bundle.expectedRoles.filter(r=>!seen.has(r));
 const summary={expected:bundle.expectedRoles.length,completed:responses.size,unavailable,missing,support,oppose,abstain,declaredModelFamilies:families.size,declaredSupportingFamilies:supportingFamilies.size,uniqueEvidenceDigests:evidence.size};
 if(oppose)return result("DISSENT_REVIEW",["OPPOSITION_MUST_NOT_BE_OVERRIDDEN",...(missing.length||unavailable?["INCOMPLETE_COUNCIL"]:[])],summary,dissent);
 if(missing.length||unavailable||support===0||abstain||supportingFamilies.size<2)return result("INSUFFICIENT",["INCOMPLETE_OR_INSUFFICIENT_DIVERSITY"],summary);
 return result("REVIEW_REQUIRED",["CONSENSUS_NOT_PROOF","MODEL_FAMILY_INDEPENDENCE_NOT_VERIFIED","CANONICAL_EVIDENCE_VERIFICATION_REQUIRED"],summary);
}

function renderCollective(m,ru){
 const e=x=>String(x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 return '<nav><a href="/?lang='+(ru?"ru":"en")+'">'+(ru?"Обзор":"Overview")+'</a></nav><h1>Collective Financial Intelligence</h1><p>HOLD · '+(ru?"Консенсус не является доказательством":"Consensus is not proof")+'</p><section><h2>'+ (ru?"Цикл коллективной проверки":"Collective review cycle")+'</h2><p>'+m.stages.map(e).join(" → ")+'</p></section><div class="grid">'+m.dependencies.map(x=>'<section><h2>'+e(x.id)+'</h2>'+x.evidence.map(y=>'<p><code>'+e(y.path)+'</code> · '+e(y.revision)+'</p>').join("")+'</section>').join("")+'</div><h2>Blockers</h2>'+m.blockers.map(x=>'<p>'+e(x)+'</p>').join("");
}
export {collectiveProject,inspectCollectiveReview,renderCollective};
