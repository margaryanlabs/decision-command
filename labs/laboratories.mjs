function laboratoryProject(s,registry){
 const pin=x=>x&&typeof x.revision==="string"&&/^[a-f0-9]{40}$/.test(x.revision)&&typeof x.blobSha==="string"&&/^[a-f0-9]{40}$/.test(x.blobSha)&&typeof x.path==="string"&&!x.path.startsWith("/")&&!x.path.split("/").includes("..");
 const a=s.ai,h=s.helix,f=s.frontier;
 if(s.schemaVersion!==1||s.writeAuthority!==false||!a||!h||!f||![a.source,a.evaluationProtocol,h.source,h.receipt,f.source].every(pin)||a.defaultMinimumClosedLoopSample!==500||a.observedClosedLoopSample!==null||a.providerAvailability!==null||a.independentEvaluation!==null||a.trainedWeights!==null||a.modelPromotionAuthority!==false||a.weightMutationAuthority!==false||a.executionAuthority!==false||h.historicalEligible!==0||h.paperAuthorized!==false||h.liveAuthorized!==false||!Number.isSafeInteger(h.archive?.responses)||h.archive.responses!==h.archive.uniqueSnapshots+h.archive.duplicates||f.originalChartersVerified!==false||f.noveltyVerified!==false||f.executionAuthority!==false)throw Error("LABORATORY_INVALID");
 if(!Array.isArray(registry.programs)||!Array.isArray(f.programIds)||f.programIds.length!==9||new Set(f.programIds).size!==9||registry.programs.length!==9||!registry.programs.every(p=>f.programIds.includes(p.id)&&p.charterStatus==="RECOVERY_REQUIRED"&&p.scientificStatus==="RESEARCH_ONLY"&&p.executionAuthority===false))throw Error("FRONTIER_SOURCE_MISMATCH");
 return {observedDate:s.observedDate,scope:s.scope,ai:{...a,status:"HOLD"},helix:{...h,status:"WAIT"},frontier:{...f,status:"RECOVERY_REQUIRED",programs:registry.programs.map(p=>({id:p.id,mission:p.mission,charterStatus:p.charterStatus,implementationStatus:p.implementationStatus,candidateDependencies:p.candidateDependencies,executionAuthority:false}))},writeAuthority:false,live:false};
}

function laboratoryAdmission(m,kind){
 if(kind==="ai")return {state:m.ai.status,blockers:m.ai.blockers,executionAuthority:false,promotionAuthority:false};
 if(kind==="helix")return {state:m.helix.status,blockers:m.helix.blockers,executionAuthority:false,promotionAuthority:false};
 if(kind==="frontier")return {state:m.frontier.status,blockers:["ORIGINAL_CHARTERS_REQUIRED","PRIOR_ART_AND_INDEPENDENT_VALIDATION_REQUIRED"],executionAuthority:false,promotionAuthority:false};
 return {state:"DENIED",blockers:["UNKNOWN_LABORATORY"],executionAuthority:false,promotionAuthority:false};
}

function esc(x){return String(x??"N/A").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}

function renderLaboratory(m,kind,ru){
 const t=(en,r)=>ru?r:en,e=esc,l=ru?"ru":"en",nav='<nav><a href="/?lang='+l+'">'+t("Overview","Обзор")+'</a> · <a href="/ai-lab?lang='+l+'">AI Laboratory</a> · <a href="/quant-lab?lang='+l+'">HELIX Quant</a> · <a href="/frontier?lang='+l+'">Frontier</a></nav>';
 const source=x=>'<p><code>'+e(x.path)+'</code><br>SHA '+e(x.revision)+'<br>Blob '+e(x.blobSha)+'</p>';
 const blockers=k=>'<h2>'+t("Blockers","Блокеры")+'</h2>'+laboratoryAdmission(m,k).blockers.map(x=>'<p>'+e(x)+'</p>').join("");
 if(kind==="ai")return nav+'<h1>AI Laboratory</h1><p>HOLD · '+e(m.observedDate)+'</p><section><h2>'+t("Existing shadow candidate gate","Существующий shadow candidate gate")+'</h2><p>'+t("Default minimum closed-loop sample","Минимальная выборка по умолчанию")+': '+e(m.ai.defaultMinimumClosedLoopSample)+'</p><p>'+t("Observed sample / providers / trained weights","Наблюдения / провайдеры / обученные веса")+': N/A</p>'+source(m.ai.source)+source(m.ai.evaluationProtocol)+'</section>'+blockers("ai");
 if(kind==="helix")return nav+'<h1>HELIX Quant Laboratory</h1><p>WAIT · '+t("Historical Q019E receipt, not live","Историческая квитанция Q019E, не live")+'</p><div class="grid"><section><h2>'+e(m.helix.historicalEligible)+' '+t("eligible","допущенных")+'</h2><p>Paper / LIVE: BLOCKED</p></section><section><h2>'+e(m.helix.archive.uniqueSnapshots)+' '+t("unique snapshots","уникальных снимка")+'</h2><p>'+e(m.helix.archive.responses)+' responses · '+e(m.helix.archive.duplicates)+' duplicates</p></section></div>'+source(m.helix.source)+source(m.helix.receipt)+blockers("helix");
 if(kind==="frontier")return nav+'<h1>Frontier Programs</h1><p>RESEARCH ONLY · RECOVERY REQUIRED</p><div class="grid">'+m.frontier.programs.map(p=>'<section><small>'+e(p.charterStatus)+'</small><h2>'+e(p.id)+'</h2><p>'+e(p.mission)+'</p><p>'+p.candidateDependencies.map(e).join(" · ")+'</p></section>').join("")+'</div>'+blockers("frontier");
 throw Error("UNKNOWN_LABORATORY");
}
export {laboratoryProject,laboratoryAdmission,renderLaboratory};
