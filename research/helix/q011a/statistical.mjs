// Q011A offline research only. No strategy promotion, orders or calibrated probability.
export function pairDiagnostic(a,b,asOf){
 const H=14400000,N=120,fail=reason=>({status:"WAIT",reason,liveAuthorized:false,paperAuthorized:false});
 if(!Number.isSafeInteger(asOf)||asOf%H!==0||!Array.isArray(a)||!Array.isArray(b))return fail("INVALID_INPUT");
 const closed=x=>x.filter(v=>v&&Number.isSafeInteger(v.t)&&v.t+H<=asOf).slice(-(N+2));
 const x=closed(a),y=closed(b);
 if(x.length!==N+2||y.length!==N+2)return fail("INSUFFICIENT_HISTORY");
 for(let i=0;i<x.length;i++)if(x[i].t!==asOf-(N+2-i)*H||y[i].t!==x[i].t||![x[i].close,y[i].close].every(v=>Number.isFinite(v)&&v>0))return fail("UNSYNCHRONIZED_OR_INVALID");
 const returns=z=>z.slice(1).map((v,i)=>Math.log(v.close)-Math.log(z[i].close));
 const u=returns(x),v=returns(y),p=u.slice(0,N),q=v.slice(0,N);
 const mean=z=>z.reduce((s,k)=>s+k,0)/z.length;
 const mx=mean(p),my=mean(q),sxx=p.reduce((s,k)=>s+(k-mx)**2,0),syy=q.reduce((s,k)=>s+(k-my)**2,0),sxy=p.reduce((s,k,i)=>s+(k-mx)*(q[i]-my),0);
 if(sxx<1e-12||syy<1e-12)return fail("DEGENERATE_VARIANCE");
 const beta=sxy/sxx,alpha=my-beta*mx,correlation=Math.max(-1,Math.min(1,sxy/Math.sqrt(sxx*syy)));
 const sd=Math.sqrt(q.reduce((s,k,i)=>s+(k-alpha-beta*p[i])**2,0)/(N-2));
 if(!Number.isFinite(sd)||sd<1e-8)return fail("DEGENERATE_RESIDUAL");
 const residual=v[N]-alpha-beta*u[N],z=residual/sd;
 if(![beta,alpha,correlation,z].every(Number.isFinite))return fail("INVALID_STATISTIC");
 const reason=correlation<.6||beta<=0?"WEAK_POSITIVE_RELATION":Math.abs(z)<2?"NO_LARGE_DEVIATION":"RESIDUAL_ANOMALY_UNVALIDATED";
 return {status:"RESEARCH_ONLY",reason,asOf,fitReturns:N,fitThrough:x[N].t+H,observedThrough:x[N+1].t+H,correlation,beta,alpha,residualSd:sd,residual,z,liveAuthorized:false,paperAuthorized:false};
}
export function adaptiveResearchDecision(diagnostics){
 const entries=Array.isArray(diagnostics)?diagnostics:[];
 const candidates=entries.filter(d=>d?.status==="RESEARCH_ONLY"&&d.reason==="RESIDUAL_ANOMALY_UNVALIDATED"&&Number.isFinite(d.z)&&Math.abs(d.z)>=2&&Number.isFinite(d.correlation)&&d.correlation>=.6&&Number.isFinite(d.beta)&&d.beta>0).map(d=>({pair:String(d.pair??"UNKNOWN"),absoluteZ:Math.abs(d.z)})).sort((a,b)=>b.absoluteZ-a.absoluteZ||a.pair.localeCompare(b.pair));
 return {status:"WAIT",reason:candidates.length?"NO_INDEPENDENT_VALIDATION":"NO_ELIGIBLE_RESEARCH_ANOMALY",researchCandidates:candidates,selectedStrategy:null,probability:null,liveAuthorized:false,paperAuthorized:false};
}
