export function stability(a,b,asOf){
 const H=14400000,N=121,unknown=reason=>({asOf,raw:"UNKNOWN",reason});
 if(!Number.isSafeInteger(asOf)||asOf%H||!Array.isArray(a)||!Array.isArray(b))return unknown("INVALID_INPUT");
 const closed=z=>z.filter(v=>v&&Number.isSafeInteger(v.t)&&v.t+H<=asOf).slice(-N);
 const x=closed(a),y=closed(b);
 if(x.length!==N||y.length!==N)return unknown("INSUFFICIENT_HISTORY");
 if(x.some((v,i)=>v.t!==asOf-(N-i)*H||y[i].t!==v.t||![v.close,y[i].close].every(p=>Number.isFinite(p)&&p>0)))return unknown("INVALID_OR_UNSYNCHRONIZED");
 const ret=z=>z.slice(1).map((v,i)=>Math.log(v.close)-Math.log(z[i].close)),u=ret(x),v=ret(y);
 const fit=(p,q)=>{const mean=z=>z.reduce((s,k)=>s+k,0)/z.length,mx=mean(p),my=mean(q),xx=p.reduce((s,k)=>s+(k-mx)**2,0),yy=q.reduce((s,k)=>s+(k-my)**2,0),xy=p.reduce((s,k,i)=>s+(k-mx)*(q[i]-my),0);if(xx<=1e-12||yy<=1e-12)return null;const beta=xy/xx,correlation=Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy)));return [beta,correlation].every(Number.isFinite)?{beta,correlation}:null;};
 const reference=fit(u.slice(0,90),v.slice(0,90)),recent=fit(u.slice(90),v.slice(90));if(!reference||!recent)return unknown("DEGENERATE_VARIANCE");
 const betaShift=reference.beta>0?Math.abs(recent.beta-reference.beta)/reference.beta:null;
 const reason=reference.correlation<.6||recent.correlation<.6?"LOW_CORRELATION":reference.beta<=0||recent.beta<=0?"NONPOSITIVE_BETA":!Number.isFinite(betaShift)||betaShift>.5?"BETA_SHIFT":"WITHIN_THRESHOLDS";
 return {asOf,raw:reason==="WITHIN_THRESHOLDS"?"STABLE":"BREAK",reason,reference,recent,betaShift};
}
export function advance(previous,observation){
 const H=14400000,t=observation?.asOf;
 const valid=Number.isSafeInteger(t)&&t%H===0,chronological=valid&&(!previous||t>previous.asOf);
 if(!chronological)return {asOf:previous?.asOf??null,streak:0,gated:"UNKNOWN",reason:"INVALID_TIME",liveAuthorized:false,paperAuthorized:false};
 const raw=["STABLE","BREAK","UNKNOWN"].includes(observation.raw)?observation.raw:"UNKNOWN";
 const streak=raw==="STABLE"?Math.min(3,1+(previous&&t-previous.asOf===H&&Number.isInteger(previous.streak)&&previous.streak>=0&&previous.streak<=3?previous.streak:0)):0;
 return {asOf:t,streak,gated:raw==="STABLE"?(streak===3?"STABLE":"WARMUP"):raw,reason:raw==="STABLE"&&streak<3?"STABILITY_CONFIRMATION":observation.reason??"UNKNOWN",liveAuthorized:false,paperAuthorized:false};
}
export function windowReport(a,b,start,end,diagnose){
 const H=14400000,A=a.bars.filter(x=>x.t>=start&&x.t<end),B=b.bars.filter(x=>x.t>=start&&x.t<end);
 if(A.length!==(end-start)/H||B.length!==A.length||A.some((x,i)=>x.t!==start+i*H||B[i].t!==x.t||![x.close,B[i].close].every(v=>Number.isFinite(v)&&v>0)))throw Error("Invalid synchronized data");
 const rawCounts={STABLE:0,BREAK:0,UNKNOWN:0},gatedCounts={STABLE:0,BREAK:0,UNKNOWN:0,WARMUP:0},reasonCounts={},transitions={};let state=null,next=122,original=0,passed=0;
 for(let i=0;i<A.length;i++){const t=A[i].t,observation=stability(A.slice(Math.max(0,i-121),i),B.slice(Math.max(0,i-121),i),t),before=state?.gated;state=advance(state,observation);rawCounts[observation.raw]++;gatedCounts[state.gated]++;reasonCounts[observation.reason]=(reasonCounts[observation.reason]??0)+1;if(before&&before!==state.gated){const k=before+"->"+state.gated;transitions[k]=(transitions[k]??0)+1;}
 if(i>=next&&i+6<A.length){const d=diagnose(A.slice(i-122,i),B.slice(i-122,i),t);if(d.reason==="RESIDUAL_ANOMALY_UNVALIDATED"){original++;if(state.gated==="STABLE")passed++;next=i+6;}}}
 return {start,end,rawCounts,gatedCounts,reasonCounts,transitions,originalEvents:original,passedEvents:passed,vetoedEvents:original-passed,liveAuthorized:false,paperAuthorized:false};
}
export function runStudy(data,diagnose){const bounds=[Date.UTC(2025,0,1),Date.UTC(2025,6,1),Date.UTC(2025,9,1),Date.UTC(2026,0,1)];return ["BTCUSDT/ETHUSDT","BTCUSDT/SOLUSDT","ETHUSDT/SOLUSDT"].map(pair=>{const [a,b]=pair.split("/");return {pair,windows:bounds.slice(0,-1).map((s,i)=>windowReport(data[a],data[b],s,bounds[i+1],diagnose))};});}
