function vaultProject(s){
 const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
 const pin=x=>x&&sha(x.revision)&&sha(x.blobSha)&&typeof x.path==="string"&&!x.path.startsWith("/")&&!x.path.split("/").includes("..")&&Number.isSafeInteger(x.byteSize)&&x.byteSize>=0;
 const id=x=>typeof x==="string"&&/^[a-z0-9-]{1,80}$/.test(x);
 if(s.schemaVersion!==1||s.rawStorageConfigured!==false||s.writeAuthority!==false||!pin(s.manifest)||!Array.isArray(s.datasets)||!Array.isArray(s.rights)||!Array.isArray(s.knowledge))throw Error("VAULT_INVALID");
 const unique=a=>new Set(a.map(x=>x.id)).size===a.length&&a.every(x=>id(x.id));
 if(!unique(s.datasets)||!unique(s.rights)||!unique(s.knowledge))throw Error("VAULT_IDS_INVALID");
 const rights=s.rights.map(x=>{if(x.review!=="PENDING"||x.licenseEvidence!==null||x.reviewedBy!==null||x.reviewedAt!==null||!Array.isArray(x.permittedUses)||x.permittedUses.length!==0)throw Error("RIGHTS_UNVERIFIED");return {id:x.id,source:x.source,review:x.review,blocker:x.blocker,licenseEvidence:null,permittedUses:[],usageAuthority:false}});
 const rids=new Set(rights.map(x=>x.id));
 const datasets=s.datasets.map(x=>{if(!rids.has(x.rightsId)||!pin(x.source)||!pin(x.receipt)||!pin(x.protocol)||! /^[a-f0-9]{64}$/.test(x.declaredContentSha256)||x.contentVerified!==false||x.independentReplication!==false||x.holdoutResult!==null||x.availability!=="GIT_BLOB_LOCATED"||!Number.isSafeInteger(x.observations)||x.observations<=0||!Number.isFinite(Date.parse(x.lastTrainCloseUtc)))throw Error("DATASET_INVALID");return {id:x.id,symbol:x.symbol,venue:x.venue,interval:x.interval,kind:x.kind,observations:x.observations,lastTrainCloseUtc:x.lastTrainCloseUtc,declaredContentSha256:x.declaredContentSha256,contentVerified:false,source:x.source,receipt:x.receipt,protocol:x.protocol,rightsId:x.rightsId,availability:x.availability,independentReplication:false,holdoutResult:null,usageAuthority:false}});
 const knowledge=s.knowledge.map(x=>{if(!pin(x.source)||x.verifiedDiscovery!==false||x.independentReplication!==false||x.fullTextReviewed!==false)throw Error("KNOWLEDGE_INVALID");return {id:x.id,title:x.title,kind:x.kind,summary:x.summary,source:x.source,verifiedDiscovery:false,independentReplication:false,fullTextReviewed:false}});
 return {observedDate:s.observedDate,scope:s.scope,datasets,rights,knowledge,manifest:s.manifest,rawStorageConfigured:false,writeAuthority:false,live:false};
}

function checkUsage(model,datasetId,purpose){const d=model.datasets.find(x=>x.id===datasetId);if(!d)return {allowed:false,reason:"UNKNOWN_DATASET"};if(purpose==="CATALOG_METADATA")return {allowed:true,reason:"FOUNDER_ONLY_METADATA"};return {allowed:false,reason:"RIGHTS_AND_CONTENT_VERIFICATION_PENDING"}}

function esc(x){return String(x??"N/A").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}

function renderVault(m,kind,ru){
 const t=(en,r)=>ru?r:en,e=esc,l=ru?"ru":"en";const nav='<nav><a href="/?lang='+l+'">'+t("Overview","Обзор")+'</a> · <a href="/data?lang='+l+'">Data Vault</a> · <a href="/rights?lang='+l+'">Data Rights</a> · <a href="/knowledge?lang='+l+'">Knowledge Vault</a></nav>';
 const pin=x=>'<p><code>'+e(x.path)+'</code><br>SHA '+e(x.revision)+'<br>Blob '+e(x.blobSha)+'</p>';
 const notice='<p>'+e(m.observedDate)+' · '+t("Metadata only; no verified rights, raw storage or scientific discovery.","Только метаданные; права, хранилище и научные открытия не подтверждены.")+'</p>';
 if(kind==="rights")return nav+'<h1>Data Rights</h1>'+notice+'<div class="grid">'+m.rights.map(x=>'<section><small>REVIEW PENDING</small><h2>'+e(x.source)+'</h2><p>'+e(x.blocker)+'</p><p>RESEARCH / TRAINING / EXPORT / COMMERCIAL: BLOCKED</p></section>').join("")+'</div>';
 if(kind==="knowledge")return nav+'<h1>Knowledge Vault</h1>'+notice+'<div class="grid">'+m.knowledge.map(x=>'<section><small>'+e(x.kind)+'</small><h2>'+e(x.title)+'</h2><p>'+e(x.summary)+'</p>'+pin(x.source)+'</section>').join("")+'</div>';
 return nav+'<h1>Data Vault</h1>'+notice+'<div class="grid">'+m.datasets.map(x=>'<section><small>'+e(x.availability)+'</small><h2>'+e(x.symbol)+'</h2><p>'+e(x.venue)+' · '+e(x.interval)+' · '+e(x.observations)+' '+t("declared bars","заявленных свечей")+'</p><p>'+e(x.lastTrainCloseUtc)+'</p>'+pin(x.source)+'<p>Declared SHA256: <code>'+e(x.declaredContentSha256)+'</code></p><p>CONTENT NOT VERIFIED · RIGHTS HOLD</p></section>').join("")+'</div>';
}
export {vaultProject,checkUsage,renderVault};
