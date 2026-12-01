function missionProject(s){
 if(s.schemaVersion!==1||s.repository!=="margaryanlabs/decision-command"||s.releaseAuthority!==false||!Number.isFinite(Date.parse(s.observedAt))||!Array.isArray(s.entries)||!Array.isArray(s.unknownScopes))throw Error("MISSION_INVALID");
 const seen=new Set();
 return {repository:s.repository,observedAt:s.observedAt,scope:s.scope,live:false,releaseAuthority:false,unknownScopes:s.unknownScopes,entries:s.entries.map(x=>{
 if(typeof x.id!=="string"||! /^[a-z0-9-]+$/.test(x.id)||seen.has(x.id)||!/^[a-f0-9]{40}$/.test(x.sha)||!Number.isFinite(Date.parse(x.updatedAt))||typeof x.branch!=="string"||!x.branch||typeof x.name!=="string"||!["open","closed","branch-observed"].includes(x.state)||!((x.pr===null&&x.state==="branch-observed")||(Number.isSafeInteger(x.pr)&&x.pr>0&&x.state!=="branch-observed")))throw Error("MISSION_ENTRY_INVALID");
 seen.add(x.id);
 const c=x.ci;
 if(c&&(!Number.isSafeInteger(c.runId)||c.runId<=0||c.headSha!==x.sha||!Number.isFinite(Date.parse(c.updatedAt))||typeof c.status!=="string"))throw Error("CI_PROVENANCE_INVALID");
 const ci=c?{runId:c.runId,headSha:c.headSha,status:c.status,conclusion:c.conclusion??null,updatedAt:c.updatedAt,source:"https://github.com/"+s.repository+"/actions/runs/"+c.runId}:null;
 const stage=x.state==="branch-observed"?"RESEARCH_OR_DEVELOPMENT":x.state==="open"?(x.draft?"DRAFT_PR":"OPEN_PR"):(x.mergedAt?"MERGED_PR":"CLOSED_PR");
 const ciState=!ci?"NOT_OBSERVED":ci.conclusion==="startup_failure"?"CI_STARTUP_FAILURE":ci.status!=="completed"?"CI_PENDING":ci.conclusion==="success"?"CI_REPORTED_SUCCESS":"CI_OTHER_CONCLUSION";
 return {id:x.id,name:x.name,pr:x.pr,branch:x.branch,sha:x.sha,updatedAt:x.updatedAt,stage,ciState,ci,source:x.pr?"https://github.com/"+s.repository+"/pull/"+x.pr:"https://github.com/"+s.repository+"/commit/"+x.sha,productionSha:null,previewSha:null,lastSuccessfulBuild:null,deployment:null,commercialReadiness:"NOT_VERIFIED"};
 })};
}

function escapeHtml(x){return String(x??"N/A").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}

function renderMission(m,ru){
 const t=(en,r)=>ru?r:en, e=escapeHtml, lang=ru?"ru":"en";
 return '<nav><a href="/?lang='+lang+'">'+t("Overview","Обзор")+'</a> · <a href="/technologies?lang='+lang+'">'+t("Technologies","Технологии")+'</a> · <a href="/research?lang='+lang+'">'+t("Research","Исследования")+'</a></nav><h1>'+t("Mission Control","Оперативный штаб")+'</h1><p>'+t("GitHub observation, not live telemetry. Deployment and commercial readiness unverified.","Наблюдение GitHub, не live-телеметрия. Деплой и коммерческая готовность не подтверждены.")+' '+e(m.observedAt)+'</p><div class="grid">'+m.entries.map(x=>'<section><small>'+e(x.stage)+'</small><h2>'+e(x.name)+'</h2><p><a href="'+e(x.source)+'">'+(x.pr?'PR #'+x.pr:t("Commit","Коммит"))+'</a></p><p><code>'+e(x.branch)+'</code><br><code>'+e(x.sha.slice(0,12))+'</code><br>'+e(x.updatedAt)+'</p><p>'+e(x.ciState)+(x.ci?' · <a href="'+e(x.ci.source)+'">CI #'+x.ci.runId+'</a>':'')+'</p><p>'+t("Production / QA / release: not verified","Production / QA / релиз: не подтверждены")+'</p></section>').join("")+'</div><h2>'+t("No verified observation","Нет подтверждённых наблюдений")+'</h2><p>'+m.unknownScopes.map(e).join(" · ")+'</p><p>HOLD · '+t("No release authority","Нет полномочий на релиз")+'</p>';
}
export {missionProject,renderMission};
