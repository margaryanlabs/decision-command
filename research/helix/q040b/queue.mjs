import {evaluate} from '../q037b/orchestrator.mjs';
function refresh(registry,evaluate){
 const ok=(v,m)=>{if(!v)throw Error(m)};
 ok(registry?.schema==="helix-alpha-genome-v1"&&Array.isArray(registry.entries)&&registry.entries.length>0,"REGISTRY");
 const ids=new Set();for(const e of registry.entries){ok(typeof e.id==="string"&&/^Q\d+[A-Z]?$/.test(e.id)&&!ids.has(e.id)&&e.authorized===false&&["BLOCKED","UNKNOWN","SCREEN_FAILED","DIAGNOSTIC_ONLY"].includes(e.status),"ENTRY");ids.add(e.id);}
 const rank=id=>id==="Q035H"?0:id==="Q035N"?1:2;
 const pending=registry.entries.filter(e=>["BLOCKED","UNKNOWN"].includes(e.status)).sort((a,b)=>rank(a.id)-rank(b.id)||a.id.localeCompare(b.id));
 const proposals=[{id:"RECOVERY_COVERAGE",action:"registry_recovery",target:"COVERAGE_GAPS"},...pending.map(e=>({id:"RECOVERY_"+e.id,action:e.status==="UNKNOWN"?"registry_recovery":"source_recovery",target:e.id}))];
 return proposals.map(p=>{const r=evaluate(registry,p,{});ok(r.status==="RECOVERY_REVIEW"&&r.executionAuthorized===false&&r.paperAuthorized===false&&r.holdoutActivated===false,"GATE");return {...p,...r};});
}
export function recoveryQueue(registry){return refresh(registry,evaluate);}
