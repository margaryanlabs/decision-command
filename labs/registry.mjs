function validHash(x){return typeof x==="string"&&/^[a-f0-9]{40}$/.test(x)}

function safeId(x){return typeof x==="string"&&/^[a-z0-9][a-z0-9-]{0,79}$/i.test(x)}

function esc(x){return String(x??"N/A").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}

function project(snapshot,recovery){
 if(snapshot.schemaVersion!==1||!validHash(snapshot.source?.revision)||!validHash(snapshot.source?.blobSha)||!Array.isArray(snapshot.entries)||!Array.isArray(recovery.programs)||!Array.isArray(recovery.historicalAssets))throw Error("REGISTRY_INVALID");
 const ids=new Set();
 const technologies=snapshot.entries.map(x=>{
  if(!safeId(x.id)||ids.has(x.id)||!Array.isArray(x.evidence)||!x.evidence.every(e=>validHash(e.revision)&&validHash(e.blobSha)&&typeof e.path==="string"&&!e.path.startsWith("/")&&!e.path.split("/").includes(".."))||x.commercialValidation!==false||x.currentRuntimeVerified!==false||x.executionAuthority!==false)throw Error("TECHNOLOGY_INVALID");
  ids.add(x.id);return {id:x.id,name:x.name,owner:x.owner,classification:x.classification,upstreamStatus:x.status,methodology:x.methodology,evidence:x.evidence,limitations:x.limitations,next:x.next,licenseReview:x.licenseReview,dataSourceReview:x.dataSourceReview,maturity:null,commercialReady:false,runtimeVerified:false,executionAuthority:false};
 });
 const seen=new Set();
 const programs=recovery.programs.map(x=>{
 if(!safeId(x.id)||seen.has(x.id)||x.scientificStatus!=="RESEARCH_ONLY"||x.commercialReady!==false||x.executionAuthority!==false||x.noveltyVerified!==false||!Array.isArray(x.candidateDependencies)||!x.candidateDependencies.every(y=>ids.has(y)))throw Error("RESEARCH_INVALID");
 seen.add(x.id);return {id:x.id,mission:x.mission,sourceKind:x.sourceKind,conceptStatus:x.conceptStatus,scientificStatus:x.scientificStatus,charterStatus:x.charterStatus,implementationStatus:x.implementationStatus,candidateDependencies:x.candidateDependencies,dependenciesStatus:x.dependenciesStatus,originalDocument:x.originalDocument,experimentResult:x.experimentResult,commercialReady:false,executionAuthority:false,noveltyVerified:false};
 });
 const history=recovery.historicalAssets.map(x=>{if(!safeId(x.id)||!validHash(x.revision)||!validHash(x.blobSha)||typeof x.path!=="string"||x.path.startsWith("/")||x.path.split("/").includes(".."))throw Error("HISTORY_INVALID");return {id:x.id,revision:x.revision,path:x.path,blobSha:x.blobSha,status:x.status,finding:x.finding}});
 return {source:snapshot.source,observedDate:snapshot.observedDate,live:false,technologies,programs,history};
}

function selectRegistry(model,path){
 if(path==="/api/technologies")return {source:model.source,observedDate:model.observedDate,live:false,entries:model.technologies};
 if(path==="/api/research")return {observedDate:model.observedDate,live:false,programs:model.programs,history:model.history};
 const m=/^\/api\/technologies\/([a-z0-9-]{1,80})$/.exec(path);
 if(m){const entry=model.technologies.find(x=>x.id===m[1]);return entry?{source:model.source,live:false,entry}:null}
 return null;
}

function renderRegistry(model,path,ru){
 const t=(en,r)=>ru?r:en;const lang=ru?"ru":"en";
 const link=(p,label)=>'<a href="'+p+'?lang='+lang+'">'+esc(label)+'</a>';
 const nav='<nav>'+link("/",t("Command","Штаб"))+' · '+link("/technologies",t("Technologies","Технологии"))+' · '+link("/research",t("Research","Исследования"))+'</nav>';
 const field=(k,v)=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>';
 const details=/^\/technologies\/([a-z0-9-]{1,80})$/.exec(path);
 if(details){const x=model.technologies.find(x=>x.id===details[1]);if(!x)return null;return nav+'<h1>'+esc(x.name)+'</h1><p>'+esc(x.upstreamStatus)+' · '+t("Maturity not assigned","Зрелость не присвоена")+'</p><section><dl>'+field(t("Owner","Подразделение"),x.owner)+field(t("Classification","Классификация"),x.classification)+field(t("Method","Метод"),x.methodology)+field(t("Limits","Ограничения"),x.limitations)+field(t("Next","Следующий шаг"),x.next)+field(t("License review","Лицензия"),x.licenseReview)+field(t("Data rights","Права на данные"),x.dataSourceReview)+'</dl><h2>'+t("Pinned evidence","Источники")+'</h2>'+x.evidence.map(e=>'<p><code>'+esc(e.path)+'</code><br>SHA '+esc(e.revision)+'<br>Blob '+esc(e.blobSha)+'</p>').join("")+'<p>'+t("No verified runtime or commercial readiness.","Runtime и коммерческая готовность не подтверждены.")+'</p></section>'}
 if(path==="/technologies")return nav+'<h1>'+t("Technology Registry","Реестр технологий")+'</h1><p>'+t("Pinned upstream snapshot, not live.","Зафиксированный снимок, не live.")+' '+esc(model.observedDate)+'</p><div class="grid">'+model.technologies.map(x=>'<section><small>'+esc(x.upstreamStatus)+'</small><h2>'+link("/technologies/"+x.id,x.name)+'</h2><p>'+esc(x.owner)+' · '+esc(x.classification)+'</p></section>').join("")+'</div>';
 if(path==="/research")return nav+'<h1>'+t("Research Registry","Реестр исследований")+'</h1><p>RESEARCH ONLY · '+esc(model.observedDate)+'</p><div class="grid">'+model.programs.map(x=>'<section><small>'+esc(x.charterStatus)+'</small><h2>'+esc(x.id)+'</h2><p>'+esc(x.mission)+'</p><p>'+esc(x.sourceKind)+'</p><p>'+x.candidateDependencies.map(y=>link("/technologies/"+y,y)).join(" · ")+'</p></section>').join("")+'</div><h2>'+t("Historical evidence","Исторические доказательства")+'</h2>'+model.history.map(x=>'<section><small>'+esc(x.status)+'</small><h2>'+esc(x.id)+'</h2><p>'+esc(x.finding)+'</p><p><code>'+esc(x.path)+'</code><br>SHA '+esc(x.revision)+'<br>Blob '+esc(x.blobSha)+'</p></section>').join("");
 return null;
}
export {project,selectRegistry,renderRegistry};
