function scienceProject(s){
 const pin=x=>x&&/^[a-f0-9]{40}$/.test(x.revision)&&/^[a-f0-9]{40}$/.test(x.blobSha)&&typeof x.path==="string"&&!x.path.startsWith("/")&&!x.path.split("/").includes("..");
 const b=s.benchmark,p=s.protocol;if(s.schemaVersion!==1||s.writeAuthority!==false||!b||!p||b.classification!=="VISIBLE_SYNTHETIC_DEVELOPMENT_ONLY"||!pin(b.source)||!pin(b.receipt)||!pin(p.historicalSource)||b.cases!==50||Object.keys(b.categories).length!==16||Object.values(b.categories).reduce((a,x)=>a+x,0)!==b.cases||b.numericCases+b.categoricalCases!==b.cases||b.modelRuns!==0||b.competitorScores!==null||b.holdoutVerified!==false||p.executionAuthority!==false||!Array.isArray(p.requiredFields)||p.requiredFields.length!==12)throw Error("SCIENCE_INVALID");
 return {observedDate:s.observedDate,benchmark:b,protocol:p,qualityClaim:"NOT_ESTABLISHED",executionAuthority:false,writeAuthority:false,live:false};
}

function reviewProposal(model,proposal){
 const missing=model.protocol.requiredFields.filter(k=>{const v=proposal?.[k];return v===undefined||v===null||(typeof v==="string"&&!v.trim())||(Array.isArray(v)&&v.length===0)});
 return {state:"HOLD",missing,blockers:[...missing.map(x=>"MISSING_"+x),"RIGHTS_AND_PROTOCOL_RECEIPTS_NOT_VERIFIED","INDEPENDENT_VALIDATION_NOT_VERIFIED","EXECUTION_AUTHORITY_DISABLED"],executionAuthority:false,promotionAuthority:false};
}

function esc(x){return String(x??"N/A").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}

function renderScience(m,kind,ru){
 const t=(en,r)=>ru?r:en,e=esc,l=ru?"ru":"en",b=m.benchmark,p=m.protocol,nav='<nav><a href="/?lang='+l+'">'+t("Overview","Обзор")+'</a> · <a href="/benchmark?lang='+l+'">Benchmark Center</a> · <a href="/protocol?lang='+l+'">Experiment Protocol</a></nav>';
 if(kind==="benchmark")return nav+'<h1>Benchmark Center</h1><p>VISIBLE SYNTHETIC DEVELOPMENT ONLY · '+e(m.observedDate)+'</p><div class="grid"><section><h2>'+e(b.cases)+' '+t("cases","задач")+'</h2><p>'+e(b.numericCases)+' numeric · '+e(b.categoricalCases)+' categorical</p></section><section><h2>'+e(b.modelRuns)+' model runs</h2><p>Competitor scores: N/A · Holdout: NOT VERIFIED</p></section></div><h2>'+t("Categories","Категории")+'</h2>'+Object.entries(b.categories).map(([k,v])=>'<p>'+e(k)+' · '+e(v)+'</p>').join("")+'<p>Scorer integration: '+e(b.scorerIntegration)+'</p><p>Source: '+e(b.source.revision)+' · '+e(b.source.path)+'</p>';
 return nav+'<h1>Experiment Protocol</h1><p>HOLD · '+t("No execution or promotion authority","Нет полномочий на запуск или продвижение")+'</p><section><h2>'+t("Research cycle","Научный цикл")+'</h2><p>'+p.phases.map(e).join(" → ")+'</p></section><h2>'+t("Required preregistration evidence","Обязательные поля пререгистрации")+'</h2>'+p.requiredFields.map(x=>'<p>'+e(x)+'</p>').join("")+'<p>'+t("Existing Frontier engine remains canonical; this is a gate contract.","Исходный Frontier engine остаётся каноническим; это контракт допуска.")+'</p>';
}
export {scienceProject,reviewProposal,renderScience};
