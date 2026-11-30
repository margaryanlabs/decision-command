// Q040F paired attribution; no new strategy or authority.
export function attribution(receipt){
 const ok=(v,m)=>{if(!v)throw Error(m)},S=["BCHUSDT","DOGEUSDT","NEARUSDT"],D=86400000;
 ok(receipt.classification==="Q040E_CONDITIONAL_ROBUST_GATES_FAILED_NOT_ADMITTED"&&receipt.executionAuthorized===false&&receipt.holdoutActivated===false&&receipt.result.robustPass===false&&receipt.result.cases.length===72,"RECEIPT");
 const cs=receipt.result.cases,rows=[];
 for(const id of ["H1","H2"])for(const clock of ["t","n"])for(const bps of [10,25])for(const symbol of S){
 const group=cs.filter(x=>x.id===id&&x.clock===clock&&x.bps===bps&&x.symbol===symbol);ok(group.length===3,"GROUP");
 const get=m=>{const a=group.filter(x=>x.method===m);ok(a.length===1,"METHOD");const c=a[0];ok(c.events.length===c.selected&&Number.isSafeInteger(c.opportunities)&&c.opportunities>=c.selected,"COUNT");const map=new Map();let last=-Infinity;for(const e of c.events){ok(Number.isSafeInteger(e.t)&&e.t%D===0&&e.exit===e.t+3*D&&e.t>=last&&Number.isFinite(e.netLowBps)&&Number.isFinite(e.netHighBps)&&e.netLowBps<=e.netHighBps&&!map.has(e.t),"EVENT");last=e.exit;map.set(e.t,e);}return {c,map};};
 const a=get("adaptive"),c=get("continuation"),r=get("recovery");ok(c.c.selected===c.c.opportunities&&r.c.selected===c.c.selected&&a.c.opportunities===c.c.opportunities&&r.c.opportunities===c.c.opportunities,"OPPORTUNITIES");
 for(const t of a.map.keys())ok(c.map.has(t),"ADAPTIVE_JOIN");
 for(const [t,v] of c.map){const z=r.map.get(t),x=a.map.get(t);ok(z&&z.exit===v.exit&&v.choice==="continuation"&&z.choice==="recovery","CONTROL_JOIN");
 let category="WAIT",low=-v.netHighBps,high=-v.netLowBps;
 if(x){category=x.choice;ok(["continuation","recovery"].includes(category)&&x.exit===v.exit,"CHOICE");const target=category==="continuation"?v:z;ok(x.netLowBps===target.netLowBps&&x.netHighBps===target.netHighBps&&x.missingMarks===target.missingMarks,"CONTROL_MISMATCH");if(category==="continuation"){low=0;high=0;}else{low=x.netLowBps-v.netHighBps;high=x.netHighBps-v.netLowBps;}}
 rows.push({id,clock,bps,symbol,t,exit:v.exit,category,low,high});
 }}
 function stats(r){return {n:r.length,low:r.reduce((s,x)=>s+x.low,0),high:r.reduce((s,x)=>s+x.high,0)};}
 const summaries=[];
 for(const id of ["H1","H2"])for(const clock of ["t","n"])for(const bps of [10,25]){
 const a=rows.filter(x=>x.id===id&&x.clock===clock&&x.bps===bps),total=stats(a),categories=Object.fromEntries(["WAIT","continuation","recovery"].map(k=>[k,stats(a.filter(x=>x.category===k))])),assets=Object.fromEntries(S.map(k=>[k,stats(a.filter(x=>x.symbol===k))]));const s=receipt.result.summary.find(x=>x.id===id&&x.clock===clock&&x.bps===bps);ok(s&&s.adaptive.n===categories.continuation.n+categories.recovery.n&&s.adaptive.opportunities===total.n,"SUMMARY");ok(Math.abs(total.low-Object.values(categories).reduce((s,x)=>s+x.low,0))<1e-8&&Math.abs(total.high-Object.values(categories).reduce((s,x)=>s+x.high,0))<1e-8,"SUM");
 const max=a.reduce((p,x)=>!p||Math.max(Math.abs(x.low),Math.abs(x.high))>Math.max(Math.abs(p.low),Math.abs(p.high))?x:p,null);
 summaries.push({id,clock,bps,total,meanLow:total.low/total.n,meanHigh:total.high/total.n,categories,assets,largestAbsoluteContribution:max});
 }
 return {classification:"PAIRED_RETROSPECTIVE_ATTRIBUTION_ONLY",summaries,rows,executionAuthorized:false,holdoutActivated:false};
}
