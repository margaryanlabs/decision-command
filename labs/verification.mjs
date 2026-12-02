function verificationProject(registry){
 const ids=["evidence","challenge","decision-memory","hypothesis-book"];
 if(!Array.isArray(registry?.technologies))throw Error("VERIFICATION_REGISTRY_INVALID");
 const dependencies=ids.map(id=>{const x=registry.technologies.find(t=>t.id===id);if(!x||x.executionAuthority!==false||!Array.isArray(x.evidence)||!x.evidence.length)throw Error("VERIFICATION_DEPENDENCY_MISSING");return {id,evidence:x.evidence,status:x.upstreamStatus};});
 return {version:"financial-verification-network-v1",status:"HOLD",dependencies,stages:["SCHEMA","POINT_IN_TIME","LINEAGE","CONTENT_CONSISTENCY","INDEPENDENT_SOURCE_REVIEW","CANONICAL_CHALLENGE","REPLAY"],blockers:["SOURCE_AUTHENTICITY_NOT_VERIFIED","CANONICAL_CHALLENGE_ADAPTER_NOT_CONNECTED","INDEPENDENT_SOURCE_REVIEW_NOT_PERFORMED","DURABLE_RECEIPTS_NOT_CONFIGURED"],verifiedClaims:null,live:false,writeAuthority:false,executionAuthority:false,promotionAuthority:false};
}

function inspectVerificationBundle(bundle){
 const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
 const ident=x=>typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/.test(x);
 const stamp=x=>Number.isSafeInteger(x)&&x>=1000000000000&&x<=4102444800000;
 const exact=(x,keys)=>!!x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
 const fail=(state,reasons,uniqueEvidence=0,sourceGroups=0)=>({state,reasons,uniqueEvidence,sourceGroups,sourceAuthenticity:"NOT_VERIFIED",claimTruth:"NOT_ESTABLISHED",executionAuthority:false,promotionAuthority:false});
 if(!exact(bundle,["claimId","cutoffMs","claimDigest","evidence"])||!ident(bundle.claimId)||!hash(bundle.claimDigest)||!stamp(bundle.cutoffMs)||!Array.isArray(bundle.evidence)||bundle.evidence.length>256)return fail("INVALID",["BUNDLE_SCHEMA_INVALID"]);
 const unique=new Map(),artifacts=new Map(),groups=new Set();let support=0,oppose=0;
 for(const e of bundle.evidence){
  if(!exact(e,["claimId","claimDigest","evidenceId","artifactId","contentDigest","sourceGroup","observedMs","availableMs","stance"])||!ident(e.claimId)||!hash(e.claimDigest)||!hash(e.evidenceId)||!hash(e.artifactId)||!hash(e.contentDigest)||!ident(e.sourceGroup)||!stamp(e.observedMs)||!stamp(e.availableMs)||!["SUPPORT","OPPOSE","NEUTRAL"].includes(e.stance))return fail("INVALID",["EVIDENCE_SCHEMA_INVALID"]);
  if(e.claimId!==bundle.claimId||e.claimDigest!==bundle.claimDigest)return fail("INVALID",["CLAIM_LINEAGE_MISMATCH"]);
  if(e.observedMs>e.availableMs||e.availableMs>bundle.cutoffMs)return fail("INVALID",["POINT_IN_TIME_VIOLATION"]);
  const signature=JSON.stringify([e.claimId,e.claimDigest,e.artifactId,e.contentDigest,e.sourceGroup,e.observedMs,e.availableMs,e.stance]);
  if(unique.has(e.evidenceId)){if(unique.get(e.evidenceId)!==signature)return fail("CONFLICT",["EVIDENCE_ID_COLLISION"]);continue;}
  unique.set(e.evidenceId,signature);
  const a=JSON.stringify([e.contentDigest,e.sourceGroup,e.observedMs,e.availableMs,e.stance]);
  if(artifacts.has(e.artifactId)){if(artifacts.get(e.artifactId)!==a)return fail("CONFLICT",["ARTIFACT_ID_COLLISION"]);continue;}
  artifacts.set(e.artifactId,a);if(e.stance!=="NEUTRAL")groups.add(e.sourceGroup);if(e.stance==="SUPPORT")support++;if(e.stance==="OPPOSE")oppose++;
 }
 if(support&&oppose)return fail("CONFLICT",["OPPOSING_EVIDENCE_REQUIRES_REVIEW"],artifacts.size,groups.size);
 if(!support)return fail("INSUFFICIENT",["NO_SUPPORTING_EVIDENCE"],artifacts.size,groups.size);
 if(groups.size<2)return fail("INSUFFICIENT",["MULTIPLE_DECLARED_SOURCE_GROUPS_REQUIRED"],artifacts.size,groups.size);
 return fail("REVIEW_REQUIRED",["SOURCE_GROUP_INDEPENDENCE_NOT_VERIFIED","CONTENT_DIGEST_NOT_RECOMPUTED","CANONICAL_CHALLENGE_NOT_EXECUTED"],artifacts.size,groups.size);
}

function renderVerification(m,ru){
 const esc=x=>String(x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 return '<nav><a href="/?lang='+(ru?"ru":"en")+'">'+(ru?"Обзор":"Overview")+'</a> · <a href="/genome?lang='+(ru?"ru":"en")+'">Genome</a></nav><h1>Financial Verification Network</h1><p>HOLD · '+(ru?"Проверка структуры и согласованности; достоверность не установлена":"Structural consistency only; truth not established")+'</p><section><h2>'+ (ru?"Этапы проверки":"Verification stages")+'</h2><p>'+m.stages.map(esc).join(" → ")+'</p></section><div class="grid">'+m.dependencies.map(x=>'<section><h2>'+esc(x.id)+'</h2>'+x.evidence.map(y=>'<p><code>'+esc(y.path)+'</code> · '+esc(y.revision)+'</p>').join("")+'</section>').join("")+'</div><h2>Blockers</h2>'+m.blockers.map(x=>'<p>'+esc(x)+'</p>').join("");
}
export {verificationProject,inspectVerificationBundle,renderVerification};
