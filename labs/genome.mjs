function genomeProject(registry){
 const wanted=["decision-memory","evidence","hypothesis-book","challenge","regime"];
 if(!Array.isArray(registry?.technologies))throw Error("GENOME_REGISTRY_INVALID");
 const dependencies=wanted.map(id=>{const x=registry.technologies.find(e=>e.id===id);if(!x||x.executionAuthority!==false||!Array.isArray(x.evidence)||!x.evidence.length)throw Error("GENOME_DEPENDENCY_MISSING");return {id,evidence:x.evidence,status:x.upstreamStatus};});
 return {version:"decision-genome-contract-v1",status:"HOLD",dependencies,preDecisionFields:["decision_id","decision_version","instrument_id","direction","decision","confidence","horizon","model_version","calculation_version","schema_version","feature_snapshot_reference","created_at","expires_at","privacy_scope"],outcomeFields:["trace_id","decision_id","updated_at","market_outcome_id","forward_return_bps","net_edge_bps"],blockers:["CANONICAL_PASSPORT_ADAPTER_NOT_CONNECTED","POINT_IN_TIME_PROVENANCE_NOT_VERIFIED","TENANT_ISOLATION_NOT_VERIFIED","INDEPENDENT_REPLAY_NOT_VERIFIED"],recordsObserved:null,writeAuthority:false,executionAuthority:false,promotionAuthority:false,live:false};
}

function reviewGenomeCandidate(pre,post=null){
 const str=x=>typeof x==="string"&&x.trim().length>0&&x.length<=512;
 const time=x=>{if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(x))return NaN;const n=Date.parse(x);if(!Number.isFinite(n))return NaN;const normalized=x.replace(/(?:\.(\d{1,3}))?Z$/,(_,v)=>"."+String(v||"").padEnd(3,"0")+"Z");return new Date(n).toISOString()===normalized?n:NaN;};
 const fields=["decision_id","decision_version","instrument_id","direction","decision","confidence","horizon","model_version","calculation_version","schema_version","feature_snapshot_reference","created_at","expires_at","privacy_scope"];
 const blockers=[];
 if(!pre||typeof pre!=="object"||Array.isArray(pre)||Object.keys(pre).length!==fields.length||fields.some(k=>!Object.hasOwn(pre,k)))blockers.push("PREDECISION_SCHEMA_INVALID");
 if(!pre||fields.filter(k=>!["decision_version","confidence","created_at","expires_at"].includes(k)).some(k=>!str(pre[k]))||!Number.isSafeInteger(pre.decision_version)||pre.decision_version<1||typeof pre.confidence!=="number"||!Number.isFinite(pre.confidence)||pre.confidence<0||pre.confidence>100||!(time(pre.expires_at)>time(pre.created_at)))blockers.push("PREDECISION_VALUES_INVALID");
 if(post!==null){
  const pfields=["trace_id","decision_id","updated_at","market_outcome_id","forward_return_bps","net_edge_bps"];
  if(!post||typeof post!=="object"||Array.isArray(post)||Object.keys(post).length!==pfields.length||pfields.some(k=>!Object.hasOwn(post,k)))blockers.push("OUTCOME_SCHEMA_INVALID");
  if(!post||!pre||!str(post.trace_id)||!str(post.market_outcome_id)||post.decision_id!==pre.decision_id||!(time(post.updated_at)>=time(pre.expires_at))||!Number.isFinite(post.forward_return_bps)||!Number.isFinite(post.net_edge_bps))blockers.push("OUTCOME_LINK_OR_TIME_INVALID");
 }
 return {shapeAccepted:blockers.length===0,state:"HOLD",blockers:[...blockers,"SOURCE_AUTHENTICITY_NOT_VERIFIED","CANONICAL_PASSPORT_REQUIRED"],executionAuthority:false,promotionAuthority:false,provesProfitability:false};
}

function renderGenome(m,ru){
 const e=x=>String(x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const l=ru?"ru":"en";
 return '<nav><a href="/?lang='+l+'">'+(ru?"Обзор":"Overview")+'</a></nav><h1>Financial Decision Genome</h1><p>HOLD · '+(ru?"Контракт исследования; реальные записи не подключены":"Research contract; real records not connected")+'</p><h2>'+ (ru?"Канонические зависимости":"Canonical dependencies")+'</h2><div class="grid">'+m.dependencies.map(x=>'<section><h2>'+e(x.id)+'</h2><p>'+e(x.status)+'</p>'+x.evidence.map(y=>'<p><code>'+e(y.path)+'</code> · '+e(y.revision)+'</p>').join("")+'</section>').join("")+'</div><h2>Pre-decision / outcome separation</h2><p>'+m.preDecisionFields.map(e).join(" · ")+'</p><p>'+m.outcomeFields.map(e).join(" · ")+'</p><h2>Blockers</h2>'+m.blockers.map(x=>'<p>'+e(x)+'</p>').join("");
}
export {genomeProject,reviewGenomeCandidate,renderGenome};
