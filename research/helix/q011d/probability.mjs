export function readOutcome(m,n){
 if(!Number.isSafeInteger(n)||n<0||m?.count!==n||!Number.isFinite(m.netCumulativeBps))throw Error("Invalid count or net");
 if(n===0){if(m.winRatePct!==null||m.netMeanBps!==null||m.netCumulativeBps!==0)throw Error("Invalid empty summary");return {n,wins:0,mean:null};}
 if(!Number.isFinite(m.winRatePct)||m.winRatePct<0||m.winRatePct>100||!Number.isFinite(m.netMeanBps))throw Error("Invalid outcome");
 const wins=Math.round(n*m.winRatePct/100);
 if(Math.abs(wins*100/n-m.winRatePct)>1e-6||Math.abs(m.netMeanBps*n-m.netCumulativeBps)>(n+1)*1e-6)throw Error("Inconsistent aggregate");
 return {n,wins,mean:m.netMeanBps};
}
export function fitOutcome(x){
 if(!Number.isSafeInteger(x?.n)||x.n<1||!Number.isSafeInteger(x.wins)||x.wins<0||x.wins>x.n||!Number.isFinite(x.mean))return null;
 const n=x.n,p=x.wins/n,z=1.959963984540054,den=1+z*z/n,center=(p+z*z/(2*n))/den,half=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/den;
 return {n,wins:x.wins,internalPredictiveFrequency:(x.wins+1)/(n+2),historicalMeanNetBps:x.mean,wilsonIID:[Math.max(0,center-half),Math.min(1,center+half)],classification:"UNCALIBRATED_HISTORICAL_BASELINE"};
}
export function scoreOutcome(f,x){
 if(!f||!x||x.n===0)return null;
 if(!Number.isSafeInteger(x.n)||x.n<1||!Number.isSafeInteger(x.wins)||x.wins<0||x.wins>x.n||!Number.isFinite(x.mean))throw Error("Invalid scoring outcome");
 const p=f.internalPredictiveFrequency;if(!(p>0&&p<1))throw Error("Invalid forecast");
 const q=x.wins/x.n;
 return {n:x.n,wins:x.wins,observedFrequency:q,meanNetBps:x.mean,brier:q*(1-p)**2+(1-q)*p*p,baselineBrier:.25,logLoss:-q*Math.log(p)-(1-q)*Math.log1p(-p),baselineLogLoss:Math.log(2)};
}
export function evaluateEvidence(e){
 const pairs=["BTCUSDT/ETHUSDT","BTCUSDT/SOLUSDT","ETHUSDT/SOLUSDT"],bounds=[Date.UTC(2025,0,1),Date.UTC(2025,6,1),Date.UTC(2025,9,1),Date.UTC(2026,0,1)];
 if(e?.classification!=="RETROSPECTIVE_DIAGNOSTIC_NOT_VALIDATED"||!Array.isArray(e.results)||e.results.length!==3)throw Error("Invalid evidence");
 return pairs.flatMap((pair,j)=>{
 const p=e.results[j];if(p.pair!==pair||p.windows?.length!==3||p.windows.some((w,i)=>w.start!==bounds[i]||w.end!==bounds[i+1]||w.costs?.length!==2||w.costs[0].bps!==10||w.costs[1].bps!==25))throw Error("Invalid window identity");
 return ["reversion","continuation"].map(direction=>{
 const models=[10,25].map((bps,k)=>{
 const [train,q3,q4]=p.windows.map(w=>readOutcome(w.costs[k][direction],w.eventCount)),fit=fitOutcome(train),evals=[q3,q4].map(x=>scoreOutcome(fit,x)),reasons=[];
 if(!fit||train.n<30)reasons.push("INSUFFICIENT_TRAINING");
 if(!(train.mean>0))reasons.push("NONPOSITIVE_TRAIN_EXPECTANCY");
 evals.forEach((r,i)=>{const label=["Q3","Q4"][i];if(!r||r.n<20)reasons.push(label+":INSUFFICIENT_SAMPLE");if(!(r?.meanNetBps>0))reasons.push(label+":NONPOSITIVE_NET");if(!(r?.brier<.25))reasons.push(label+":NO_BRIER_IMPROVEMENT");});
 return {bps,fit,evaluation:evals,diagnosticGatePassed:reasons.length===0,reasons};
 });
 return {pair,direction,models,diagnosticGatePassed:models.every(m=>m.diagnosticGatePassed),status:"WAIT",probability:null,selectedStrategy:null,liveAuthorized:false,paperAuthorized:false};
 });
 });
}
