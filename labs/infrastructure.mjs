function infrastructureProject(s){
 if(s.schemaVersion!==1||s.writeAuthority!==false||s.actualTotalCost!==null||!Array.isArray(s.services)||!Array.isArray(s.deploys)||!Array.isArray(s.reservedQA)||!Array.isArray(s.unobservedProviders))throw Error("INFRA_INVALID");
 const ids=new Set(),deployIds=new Set(),sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
 const services=s.services.map(x=>{if(!/^srv-[a-z0-9]+$/.test(x.id)||ids.has(x.id)||!["Primary","LABS"].includes(x.workspace)||typeof x.name!=="string"||x.actualCost!==null||x.health!==null)throw Error("SERVICE_INVALID");ids.add(x.id);return {id:x.id,name:x.name,workspace:x.workspace,type:x.type,branch:x.branch,plan:x.plan,suspended:x.suspended,autoDeploy:x.autoDeploy,updatedAt:x.updatedAt,reservedQA:s.reservedQA.includes(x.id),health:null,actualCost:null}});
 const deploys=s.deploys.map(x=>{if(!ids.has(x.serviceId)||!/^dep-[a-z0-9]+$/.test(x.id)||deployIds.has(x.id)||!sha(x.sha)||!Number.isFinite(Date.parse(x.updatedAt))||!["live","build_failed","deactivated","update_failed","canceled","created","build_in_progress"].includes(x.status))throw Error("DEPLOY_INVALID");deployIds.add(x.id);return {serviceId:x.serviceId,id:x.id,status:x.status,sha:x.sha,updatedAt:x.updatedAt}});
 if(new Set(s.reservedQA).size!==s.reservedQA.length||!s.reservedQA.every(id=>ids.has(id)))throw Error("QA_INVALID");
 const c=s.candidate;if(!c||!Number.isSafeInteger(c.pr)||!sha(c.sha)||new Set([c.productionService,c.nodeQA,c.pythonQA]).size!==3||!ids.has(c.productionService)||!s.reservedQA.includes(c.nodeQA)||!s.reservedQA.includes(c.pythonQA))throw Error("CANDIDATE_INVALID");
 const lookup=id=>{const list=deploys.filter(d=>d.serviceId===id).sort((a,b)=>Date.parse(b.updatedAt)-Date.parse(a.updatedAt));return {latest:list[0]??null,live:list.find(d=>d.status==="live")??null}};
 const production=lookup(c.productionService),node=lookup(c.nodeQA),python=lookup(c.pythonQA);
 const blockers=["FULL_ACCEPTANCE_NOT_VERIFIED","SECURITY_AND_DB_COMPATIBILITY_NOT_VERIFIED","RELEASE_AUTHORITY_DISABLED"];
 if(node.latest?.sha===c.sha&&node.latest.status==="build_failed")blockers.push("NODE_QA_BUILD_FAILED");
 if(node.live?.sha!==c.sha)blockers.push("NODE_QA_CANDIDATE_NOT_LIVE");
 if(python.live?.sha!==c.sha)blockers.push("PYTHON_QA_CANDIDATE_NOT_LIVE");
 const manifest={version:null,pr:c.pr,candidateSha:c.sha,productionLive:production.live,productionLatest:production.latest,nodeQA:node,pythonQA:python,status:"HOLD",blockers,rollbackTarget:null,components:null,dependencies:null,testReceipts:null,securityReceipts:null,databaseCompatibility:null,dataPermissions:null,featureFlags:null,releaseAuthority:false};
 return {observedDate:s.observedDate,scope:s.scope,live:false,services,deploys,manifest,actualTotalCost:null,unobservedProviders:s.unobservedProviders,writeAuthority:false};
}

function esc(x){return String(x??"N/A").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}

function renderInfra(m,release,ru){
 const t=(en,r)=>ru?r:en,l=ru?"ru":"en",e=esc;
 const nav='<nav><a href="/?lang='+l+'">'+t("Overview","Обзор")+'</a> · <a href="/mission?lang='+l+'">Mission Control</a> · <a href="/infrastructure?lang='+l+'">Infrastructure</a> · <a href="/release?lang='+l+'">Release Command</a></nav>';
 const dep=(title,d)=>'<section><h2>'+e(title)+'</h2><p>'+e(d?.status)+'</p><p><code>'+e(d?.sha)+'</code></p><p>'+e(d?.id)+' · '+e(d?.updatedAt)+'</p></section>';
 if(release){const x=m.manifest;return nav+'<h1>Release Command</h1><p>HOLD · PR #'+e(x.pr)+' · '+e(m.observedDate)+'</p><p>'+t("Candidate","Кандидат")+' <code>'+e(x.candidateSha)+'</code></p><div class="grid">'+dep("Production live",x.productionLive)+dep("Production latest attempt",x.productionLatest)+dep("Node QA latest",x.nodeQA.latest)+dep("Python QA latest",x.pythonQA.latest)+'</div><h2>'+t("Release blockers","Блокеры релиза")+'</h2>'+x.blockers.map(z=>'<p>'+e(z)+'</p>').join("")+'<p>'+t("Rollback target and full test receipts: N/A. Live deployment is not proof of passing tests.","Rollback и полные тестовые квитанции: N/A. Live не доказывает успешные тесты.")+'</p>'}
 return nav+'<h1>'+t("Infrastructure Registry","Реестр инфраструктуры")+'</h1><p>'+e(m.observedDate)+' · '+t("Historical observation, not live health or billing","Исторический снимок, не live-состояние или биллинг")+'</p><div class="grid">'+m.services.map(x=>'<section><small>'+e(x.workspace)+' · '+e(x.type)+'</small><h2>'+e(x.name)+'</h2><p>'+e(x.plan)+' · '+e(x.suspended)+'</p><p><code>'+e(x.branch)+'</code></p><p>'+e(x.id)+'</p><p>'+t("Health / actual cost: N/A","Здоровье / фактические расходы: N/A")+'</p>'+(x.reservedQA?'<p>RESERVED · UNIFIED QA</p>':'')+'</section>').join("")+'</div><p>'+t("Other providers not observed","Остальные провайдеры не проверены")+': '+m.unobservedProviders.map(e).join(" · ")+'</p>';
}
export {infrastructureProject,renderInfra};
