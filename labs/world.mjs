function worldProject(registry){
 const ids=["event-graph","impact","contagion","knowledge-graph","regime","scenario","evidence"];
 if(!Array.isArray(registry?.technologies))throw Error("WORLD_REGISTRY_INVALID");
 const dependencies=ids.map(id=>{const x=registry.technologies.find(t=>t.id===id);if(!x||x.executionAuthority!==false||!Array.isArray(x.evidence)||!x.evidence.length)throw Error("WORLD_DEPENDENCY_MISSING");return {id,evidence:x.evidence,status:x.upstreamStatus};});
 return {version:"financial-world-model-contract-v1",status:"HOLD",dependencies,entityKinds:["ASSET","COMPANY","ECONOMY","EVENT","REGIME","FACTOR","SECTOR","CURRENCY","POLICY","COMMODITY"],relationClasses:["SOURCE_ASSERTION","CALCULATION","ASSOCIATION","HYPOTHESIS","CAUSAL_CANDIDATE"],blockers:["CANONICAL_GRAPH_ADAPTERS_NOT_CONNECTED","ENTITY_RESOLUTION_NOT_VERIFIED","SOURCE_AUTHENTICITY_NOT_VERIFIED","CAUSAL_IDENTIFICATION_NOT_ESTABLISHED","DURABLE_BITEMPORAL_STORAGE_NOT_CONFIGURED"],observedGraph:null,live:false,writeAuthority:false,executionAuthority:false,promotionAuthority:false};
}

function inspectWorldSnapshot(input){
 const exact=(x,k)=>!!x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(a=>Object.hasOwn(x,a));
 const id=x=>typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/.test(x);
 const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
 const stamp=x=>Number.isSafeInteger(x)&&x>=1000000000000&&x<=4102444800000;
 const finite=x=>typeof x==="number"&&Number.isFinite(x);
 const types=["ASSET","COMPANY","ECONOMY","EVENT","REGIME","FACTOR","SECTOR","CURRENCY","POLICY","COMMODITY"];
 const rules={ISSUED_BY:{from:["ASSET"],to:["COMPANY","ECONOMY"],classes:["SOURCE_ASSERTION"]},LOCATED_IN:{from:["COMPANY"],to:["ECONOMY"],classes:["SOURCE_ASSERTION"]},MEMBER_OF:{from:["COMPANY"],to:["SECTOR"],classes:["SOURCE_ASSERTION"]},MENTIONS:{from:["EVENT"],to:types,classes:["SOURCE_ASSERTION"]},EXPOSED_TO:{from:["ASSET","COMPANY","ECONOMY","SECTOR"],to:["FACTOR","CURRENCY","COMMODITY","POLICY","REGIME"],classes:["SOURCE_ASSERTION","CALCULATION","HYPOTHESIS"]},CORRELATED_WITH:{from:["ASSET","CURRENCY","COMMODITY","FACTOR","ECONOMY"],to:["ASSET","CURRENCY","COMMODITY","FACTOR","ECONOMY"],classes:["ASSOCIATION"]},POTENTIAL_IMPACT:{from:["EVENT","FACTOR","POLICY","REGIME","ECONOMY","COMMODITY"],to:types,classes:["HYPOTHESIS","ASSOCIATION","CAUSAL_CANDIDATE"]},CLASSIFIED_AS:{from:["ASSET","ECONOMY"],to:["REGIME"],classes:["CALCULATION","HYPOTHESIS"]}};
 const result=(state,reasons,summary=null)=>({state,reasons,summary,sourceAuthenticity:"NOT_VERIFIED",causalIdentification:"NOT_ESTABLISHED",predictionAuthority:false,executionAuthority:false,promotionAuthority:false});
 if(!exact(input,["asOfMs","validAtMs","entities","relations"])||!stamp(input.asOfMs)||!stamp(input.validAtMs)||input.validAtMs>input.asOfMs||!Array.isArray(input.entities)||!Array.isArray(input.relations)||input.entities.length>2000||input.relations.length>5000)return result("INVALID",["SNAPSHOT_SCHEMA_INVALID"]);
 const nodes=new Map(),edges=new Set(),active=new Map(),counts={SOURCE_ASSERTION:0,CALCULATION:0,ASSOCIATION:0,HYPOTHESIS:0,CAUSAL_CANDIDATE:0};let excluded=0;
 for(const n of input.entities){
  if(!exact(n,["id","kind","label","availableMs","evidenceDigest"])||!id(n.id)||nodes.has(n.id)||!types.includes(n.kind)||typeof n.label!=="string"||!n.label.trim()||n.label.length>200||!stamp(n.availableMs)||n.availableMs>input.asOfMs||!hash(n.evidenceDigest))return result("INVALID",["ENTITY_INVALID_OR_UNAVAILABLE"]);
  nodes.set(n.id,n);
 }
 for(const e of input.relations){
  if(!exact(e,["id","from","to","kind","classification","validFromMs","validToMs","availableMs","evidenceDigest","methodologyId","value","unit"])||!id(e.id)||edges.has(e.id)||!nodes.has(e.from)||!nodes.has(e.to)||e.from===e.to||!Object.hasOwn(rules,e.kind)||!stamp(e.validFromMs)||!(e.validToMs===null||(stamp(e.validToMs)&&e.validToMs>e.validFromMs))||!stamp(e.availableMs)||e.availableMs>input.asOfMs||e.validFromMs>e.availableMs||!hash(e.evidenceDigest)||!id(e.methodologyId))return result("INVALID",["RELATION_INVALID_OR_UNAVAILABLE"]);
  edges.add(e.id);
  const rule=rules[e.kind];if(!rule.from.includes(nodes.get(e.from).kind)||!rule.to.includes(nodes.get(e.to).kind)||!rule.classes.includes(e.classification)||e.availableMs<Math.max(nodes.get(e.from).availableMs,nodes.get(e.to).availableMs))return result("INVALID",["RELATION_TYPE_OR_LINEAGE_INVALID"]);
  if(e.kind==="CORRELATED_WITH"&&(!finite(e.value)||Math.abs(e.value)>1||e.unit!=="COEFFICIENT"))return result("INVALID",["CORRELATION_INVALID"]);
  if(e.kind!=="CORRELATED_WITH"&&!(e.value===null&&e.unit===null)&&!(e.classification==="CALCULATION"&&finite(e.value)&&id(e.unit)))return result("INVALID",["MEASUREMENT_INVALID"]);
  if(e.validFromMs>input.validAtMs||(e.validToMs!==null&&e.validToMs<=input.validAtMs)){excluded++;continue;}
  const endpoints=e.kind==="CORRELATED_WITH"?[e.from,e.to].sort():[e.from,e.to];
  const key=JSON.stringify([...endpoints,e.kind,e.classification,e.methodologyId]);
  const signature=JSON.stringify([e.value,e.unit]);
  if(active.has(key)){if(active.get(key)!==signature)return result("CONFLICT",["ACTIVE_RELATION_MEASUREMENT_CONFLICT"]);return result("INVALID",["DUPLICATE_ACTIVE_RELATION"]);}
  active.set(key,signature);counts[e.classification]++;
 }
 const summary={entities:nodes.size,activeRelations:active.size,inactiveRelations:excluded,relationCounts:counts};
 return result(active.size?"REVIEW_REQUIRED":"INSUFFICIENT",["SOURCE_AUTHENTICITY_NOT_VERIFIED","ENTITY_RESOLUTION_NOT_VERIFIED","CAUSAL_IDENTIFICATION_NOT_ESTABLISHED"],summary);
}

function renderWorld(m,ru){
 const e=x=>String(x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 return '<nav><a href="/?lang='+(ru?"ru":"en")+'">'+(ru?"Обзор":"Overview")+'</a></nav><h1>Financial World Model</h1><p>HOLD · '+(ru?"Причинность не установлена; живой граф не подключён":"Causality not established; live graph not connected")+'</p><section><h2>'+ (ru?"Типы сущностей":"Entity kinds")+'</h2><p>'+m.entityKinds.map(e).join(" · ")+'</p><h2>'+ (ru?"Классы связей":"Relation classes")+'</h2><p>'+m.relationClasses.map(e).join(" · ")+'</p></section><div class="grid">'+m.dependencies.map(x=>'<section><h2>'+e(x.id)+'</h2>'+x.evidence.map(y=>'<p><code>'+e(y.path)+'</code> · '+e(y.revision)+'</p>').join("")+'</section>').join("")+'</div><h2>Blockers</h2>'+m.blockers.map(x=>'<p>'+e(x)+'</p>').join("");
}
export {worldProject,inspectWorldSnapshot,renderWorld};
