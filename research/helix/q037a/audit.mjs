// Research audit only; does not authorize strategies.
export function audit(g){
 const ok=(x,m)=>{if(!x)throw Error(m)};
 ok(g.schema==="helix-alpha-genome-v1"&&/^[a-f0-9]{40}$/.test(g.sourceCommit)&&Array.isArray(g.entries)&&Array.isArray(g.economics),"SCHEMA");
 const ids=new Set(),states=["SCREEN_FAILED","BLOCKED","DIAGNOSTIC_ONLY","UNKNOWN"],counts=Object.fromEntries(states.map(s=>[s,0]));
 for(const e of g.entries){ok(/^Q\d{3}[A-Z]$/.test(e.id)&&!ids.has(e.id)&&/^[a-f0-9]{40}$/.test(e.blob)&&typeof e.path==="string"&&e.path.endsWith(".json")&&e.evidence?.length>0&&states.includes(e.status)&&e.authorized===false,"ENTRY "+e.id);ids.add(e.id);counts[e.status]++;ok((e.reason==="unreadable")===(e.status==="UNKNOWN")&&(e.reason==="source")===(e.status==="BLOCKED"),"CLASSIFICATION");}
 const econIds=new Set(),economics=[];
 for(const e of g.economics){ok(ids.has(e.id)&&!econIds.has(e.id)&&g.entries.find(x=>x.id===e.id).status==="SCREEN_FAILED"&&typeof e.denominator==="string"&&e.denominator.length>0&&[e.n,e.active,e.groups].every(Number.isSafeInteger)&&e.n>=e.active&&e.active>=e.groups&&e.groups>=0&&e.n>0,"ECON_SCOPE");econIds.add(e.id);ok([e.gross,e.funding,e.fee10,e.fee25,e.net10,e.net25].every(Number.isFinite)&&e.fee25>=e.fee10&&e.fee10>=0,"ECON_FINITE");
 const pre=e.gross+e.funding;ok(Math.abs(pre-e.fee10-e.net10)<1e-8&&Math.abs(pre-e.fee25-e.net25)<1e-8,"RECONCILE "+e.id);
 economics.push({id:e.id,denominator:e.denominator,preCostBps:pre,net10:e.net10,net25:e.net25,active:e.active,groups:e.groups,classification:pre<=0?"NEGATIVE_PRE_COST":e.net10<=0?"COST_ERASES_EDGE":e.net25<=0?"STRESS_COST_ERASES_EDGE":"POSITIVE_POOLED_NOT_ADMITTED",breakEvenCostPerSideBps:e.fee10>0&&pre>0?10*pre/e.fee10:null});
 }
 return {counts,economics,authorized:0};
}
