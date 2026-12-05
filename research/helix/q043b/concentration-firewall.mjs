// Q043B: post-hoc research diagnostic only; never grants trading authority.
// Policy is caller supplied; no empirically calibrated threshold is claimed.
export function concentrationFirewall(rows,policy){
 const denied=(reason)=>({status:"REJECTED",reason,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false});
 if(!Array.isArray(rows)||rows.length<1||rows.length>100000||!policy||!Number.isSafeInteger(policy.minActiveGroups)||policy.minActiveGroups<4||!Number.isFinite(policy.maxTopThreeShare)||policy.maxTopThreeShare<=0||policy.maxTopThreeShare>1)return denied("INVALID_INPUT");
 const ids=new Set(),groups=new Map(),windows=new Map();
 for(const r of rows){
  if(!r||typeof r.id!=="string"||!r.id||ids.has(r.id)||typeof r.window!=="string"||!r.window||typeof r.group!=="string"||!r.group||typeof r.active!=="boolean"||!Number.isFinite(r.net)||(!r.active&&r.net!==0))return denied("INVALID_ROW");
  ids.add(r.id);const k=JSON.stringify([r.window,r.group]);
  const g=groups.get(k)??{n:0,active:0,net:0};g.n++;g.active+=Number(r.active);g.net+=r.net;groups.set(k,g);
  const w=windows.get(r.window)??{n:0,active:0,net:0};w.n++;w.active+=Number(r.active);w.net+=r.net;windows.set(r.window,w);
 }
 const all=[...groups.values()],a=all.filter(g=>g.active>0),p=a.filter(g=>g.net>0).sort((x,y)=>y.net-x.net),total=all.reduce((s,g)=>s+g.net,0),positive=p.reduce((s,g)=>s+g.net,0);
 if(!Number.isFinite(total)||!Number.isFinite(positive)||[...windows.values()].some(w=>!Number.isFinite(w.net))||all.some(g=>!Number.isFinite(g.net)))return denied("NUMERIC_OVERFLOW");
 const drop=k=>{if(p.length<k)return null;const removed=p.slice(0,k),n=rows.length-removed.reduce((s,g)=>s+g.n,0);return n>0?(total-removed.reduce((s,g)=>s+g.net,0))/n:null;};
 const metrics={n:rows.length,activeGroups:a.length,positiveGroups:p.length,netBps:total/rows.length,topThreeShare:positive>0&&p.length>=3?p.slice(0,3).reduce((s,g)=>s+g.net,0)/positive:null,withoutTop1:drop(1),withoutTop3:drop(3),windows:[...windows].map(([window,w])=>({window,n:w.n,active:w.active,netBps:w.net/w.n,withoutWindow:w.n<rows.length?(total-w.net)/(rows.length-w.n):null}))};
 const checks={capacity:a.length>=policy.minActiveGroups,positiveNet:metrics.netBps>0,concentration:metrics.topThreeShare!==null&&metrics.topThreeShare<=policy.maxTopThreeShare,trimmed:metrics.withoutTop1!==null&&metrics.withoutTop1>0&&metrics.withoutTop3!==null&&metrics.withoutTop3>0,regime:windows.size>=2&&metrics.windows.every(w=>w.active>0&&w.netBps>0&&w.withoutWindow!==null&&w.withoutWindow>0)};
 return {status:Object.values(checks).every(Boolean)?"DIAGNOSTIC_PASS_ONLY":"REJECTED",checks,metrics,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false};
}
