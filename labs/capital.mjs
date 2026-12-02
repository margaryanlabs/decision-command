function capitalProject(s){
 const pin=x=>x&&/^[a-f0-9]{40}$/.test(x.revision)&&/^[a-f0-9]{40}$/.test(x.blobSha)&&typeof x.path==="string"&&!x.path.startsWith("/")&&!x.path.split("/").includes("..");
 if(s.schemaVersion!==1||s.writeAuthority!==false||s.verifiedDiscoveries!==0)throw Error("CAPITAL_INVALID");
 for(const k of ["ip","models","library","experiments","failures"]){const rows=s[k];if(!Array.isArray(rows)||new Set(rows.map(x=>x.id)).size!==rows.length||rows.some(x=>!pin(x.source)||typeof x.id!=="string"||!/^[a-z0-9-]+$/.test(x.id)))throw Error("CAPITAL_SOURCE_INVALID")}
 if(s.ip.some(x=>x.ownership!=="UNVERIFIED"||x.license!=="PENDING"||x.valuation!==null||x.patentStatus!=="NOT_VERIFIED"||x.commercialReady!==false)||s.models.some(x=>x.weights!==null||x.trainingRun!==null||x.modelScore!==null)||s.experiments.some(x=>x.independentValidation!==false||x.paperAuthorized!==false||x.liveAuthorized!==false)||s.failures.some(x=>x.status!=="REJECTED"||typeof x.reason!=="string"||!x.reason||!Number.isSafeInteger(x.sourceIndex)))throw Error("CAPITAL_AUTHORITY_INVALID");
 return {...s,live:false};
}

function esc(x){return String(x??"N/A").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}

function renderCapital(m,kind,ru){
 const t=(en,r)=>ru?r:en,e=esc,l=ru?"ru":"en",labels={ip:"IP Vault",models:"Model Registry",library:"Scientific Library",experiments:"Experiment Memory",failures:"Failure Intelligence"};
 if(!Object.hasOwn(labels,kind))throw Error("CAPITAL_SECTION");
 return '<nav><a href="/?lang='+l+'">'+t("Overview","Обзор")+'</a> · '+Object.entries(labels).map(([k,v])=>'<a href="/'+k+'?lang='+l+'">'+e(v)+'</a>').join(" · ")+'</nav><h1>'+e(labels[kind])+'</h1><p>'+e(m.observedDate)+' · '+t("Historical evidence only; no newly verified discovery or commercial rights.","Исторические доказательства; новые открытия и коммерческие права не подтверждены.")+'</p><div class="grid">'+m[kind].map(x=>'<section><small>'+e(x.kind??x.status??x.outcome??x.ownership)+'</small><h2>'+e(x.name??x.title)+'</h2><p>'+e(x.reason??(kind==="models"?"No trained weights or scores verified":kind==="ip"?"Ownership and licensing pending":x.outcome??"Internal document"))+'</p><p><code>'+e(x.source.path)+'</code><br>SHA '+e(x.source.revision)+'<br>Blob '+e(x.source.blobSha)+'</p></section>').join("")+'</div>';
}
export {capitalProject,renderCapital};
