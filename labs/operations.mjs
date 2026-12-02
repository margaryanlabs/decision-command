function operationsProject(s){
 const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
 if(s.schemaVersion!==1||s.previewAuthority!==false||s.writeAuthority!==false||!Array.isArray(s.tasks)||!Array.isArray(s.gates)||!Array.isArray(s.directives))throw Error("OPERATIONS_INVALID");
 const ids=new Set();
 const tasks=s.tasks.map(x=>{if(!/^LABS-\d{3}$/.test(x.id)||ids.has(x.id)||!["PARTIAL","IMPLEMENTED","HOLD","PENDING"].includes(x.status)||x.acceptance!=="NOT_VERIFIED"||!Array.isArray(x.dependencies)||!Array.isArray(x.evidence)||!x.evidence.every(e=>sha(e.revision)&&sha(e.blobSha)&&typeof e.path==="string"&&e.path.startsWith("labs/recovery/")&&!e.path.split("/").includes(".."))||typeof x.blocker!=="string")throw Error("TASK_INVALID");ids.add(x.id);return {id:x.id,title:x.title,status:x.status,dependencies:x.dependencies,blocker:x.blocker,evidence:x.evidence,owner:x.owner,priority:x.priority,acceptance:x.acceptance}});
 const byId=new Map(tasks.map(x=>[x.id,x])), active=new Set(),done=new Set();
 function walk(id){if(!byId.has(id)||active.has(id))throw Error("TASK_DEPENDENCY_INVALID");if(done.has(id))return;active.add(id);for(const d of byId.get(id).dependencies)walk(d);active.delete(id);done.add(id)}
 for(const t of tasks)walk(t.id);
 const gs=new Set();for(const g of s.gates){if(typeof g.id!=="string"||gs.has(g.id)||g.state!=="PENDING"||g.receipt!==null)throw Error("PREVIEW_GATE_INVALID");gs.add(g.id)}
 return {observedDate:s.observedDate,scope:s.scope,directives:s.directives,tasks,gates:s.gates,previewStatus:"HOLD",previewAuthority:false,writeAuthority:false,durableTaskStorage:false,live:false};
}

function auditEvent(event){
 if(!event||Object.keys(event).sort().join(",")!=="at,event,route,status"||event.event!=="LABS_ACCESS"||![200,401,403,503].includes(event.status)||!Number.isFinite(Date.parse(event.at))||!["OVERVIEW","INVENTORY","MISSION","TECHNOLOGY","RESEARCH","INFRASTRUCTURE","RELEASE","OPERATIONS","SECURITY","DATA","RIGHTS","KNOWLEDGE","IP","MODELS","LIBRARY","EXPERIMENTS","FAILURES","BENCHMARK","PROTOCOL","AI_LAB","QUANT_LAB","FRONTIER","LABORATORIES","GENOME","VERIFICATION","EDGE","WORLD","KNOWLEDGE_GRAPH","AUTONOMOUS_RESEARCH","COLLECTIVE","SIMULATION","OTHER"].includes(event.route))throw Error("AUDIT_EVENT_INVALID");
 return {event:event.event,route:event.route,status:event.status,at:event.at};
}

function auditRoute(path){
 if(path==="/")return "OVERVIEW";
 for(const [p,k] of [["/data","DATA"],["/rights","RIGHTS"],["/knowledge","KNOWLEDGE"],["/ip","IP"],["/models","MODELS"],["/library","LIBRARY"],["/experiments","EXPERIMENTS"],["/failures","FAILURES"],["/benchmark","BENCHMARK"],["/protocol","PROTOCOL"],["/science","PROTOCOL"],["/ai-lab","AI_LAB"],["/quant-lab","QUANT_LAB"],["/frontier","FRONTIER"],["/laboratories","LABORATORIES"],["/genome","GENOME"],["/verification","VERIFICATION"],["/edge","EDGE"],["/world","WORLD"],["/knowledge-graph","KNOWLEDGE_GRAPH"],["/autonomous-research","AUTONOMOUS_RESEARCH"],["/collective","COLLECTIVE"],["/simulation","SIMULATION"]])if(path===p||path==="/api"+p)return k;
 for(const [p,k] of [["/api/inventory","INVENTORY"],["/mission","MISSION"],["/api/mission","MISSION"],["/technologies","TECHNOLOGY"],["/api/technologies","TECHNOLOGY"],["/research","RESEARCH"],["/api/research","RESEARCH"],["/infrastructure","INFRASTRUCTURE"],["/api/infrastructure","INFRASTRUCTURE"],["/release","RELEASE"],["/api/release","RELEASE"],["/operations","OPERATIONS"],["/api/operations","OPERATIONS"],["/security","SECURITY"],["/api/security","SECURITY"]])if(path===p||(k==="TECHNOLOGY"&&path.startsWith(p+"/")))return k;
 return "OTHER";
}

async function requireAudit(sink,event){
 try{if(typeof sink!=="function")return false;return await sink(auditEvent(event))===true}catch{return false}
}

function esc(x){return String(x??"N/A").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}

function renderOperations(m,security,ru){
 const t=(en,r)=>ru?r:en,l=ru?"ru":"en",e=esc;
 const nav='<nav><a href="/?lang='+l+'">'+t("Overview","Обзор")+'</a> · <a href="/operations?lang='+l+'">'+t("Operations","Операции")+'</a> · <a href="/security?lang='+l+'">'+t("Security","Безопасность")+'</a></nav>';
 if(security)return nav+'<h1>'+t("Security & Preview Gate","Безопасность и Preview Gate")+'</h1><p>HOLD · '+t("No deployment authority","Нет полномочий на деплой")+'</p><div class="grid">'+m.gates.map(g=>'<section><small>'+e(g.state)+'</small><h2>'+e(g.id)+'</h2></section>').join("")+'</div><p>'+t("Audit requires an acknowledged sink. Durable storage not configured.","Аудит требует подтверждения записи. Постоянное хранилище не настроено.")+'</p>';
 return nav+'<h1>'+t("CEO Directives & Operations","CEO Directives и задачи")+'</h1><p>'+e(m.observedDate)+' · '+t("Read-only recovery ledger, not live task state","Снимок реестра задач, не live")+'</p>'+m.directives.map(d=>'<section><h2>'+e(d.title)+'</h2><p>'+e(d.authority)+'</p>'+d.constraints.map(c=>'<p>'+e(c)+'</p>').join("")+'</section>').join("")+'<div class="grid">'+m.tasks.map(x=>'<section><small>'+e(x.id)+' · '+e(x.status)+'</small><h2>'+e(x.title)+'</h2><p>'+e(x.blocker)+'</p><p>'+t("Dependencies","Зависимости")+': '+x.dependencies.map(e).join(" · ")+'</p><p>'+t("Evidence","Доказательства")+': '+x.evidence.map(z=>e(z.path)+' · '+e(z.revision.slice(0,12))).join(" · ")+'</p></section>').join("")+'</div>';
}
export {operationsProject,auditEvent,auditRoute,requireAudit,renderOperations};
