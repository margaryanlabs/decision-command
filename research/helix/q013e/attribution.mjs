export function attribute(e){
 const pairs=["BTCUSDT/ETHUSDT","BTCUSDT/SOLUSDT","ETHUSDT/SOLUSDT"],bounds=[Date.UTC(2025,0,1),Date.UTC(2025,6,1),Date.UTC(2025,9,1),Date.UTC(2026,0,1)],dirs=["reversion","continuation"],rows=[];
 const close=(a,b,tol=1e-6)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol+1e-10;
 if(e?.classification!=="RETROSPECTIVE_DIAGNOSTIC_NOT_VALIDATED"||!Array.isArray(e.results)||e.results.length!==3)throw Error("EVIDENCE_IDENTITY");
 for(let j=0;j<3;j++){
 const p=e.results[j];if(p.pair!==pairs[j]||!Array.isArray(p.windows)||p.windows.length!==3)throw Error("PAIR_IDENTITY");
 for(let i=0;i<3;i++){
 const w=p.windows[i],n=w.eventCount;if(w.start!==bounds[i]||w.end!==bounds[i+1]||!Number.isSafeInteger(n)||n<=0||!Array.isArray(w.costs)||w.costs.length!==2||w.costs[0].bps!==10||w.costs[1].bps!==25)throw Error("WINDOW_IDENTITY");
 const [a,b]=w.costs,tol=(n+3)*1e-6;
 for(const c of [a,b]){
 if(c.cash?.netCumulativeBps!==0||!close(c.reversion?.grossMeanBps,-c.continuation?.grossMeanBps)||!close(c.reversion?.fundingBps,-c.continuation?.fundingBps)||!close(c.reversion?.feesBps,c.continuation?.feesBps))throw Error("DIRECTION_SYMMETRY");
 for(const d of dirs){const x=c[d];if(x.count!==n||![x.grossMeanBps,x.netMeanBps,x.netCumulativeBps,x.feesBps,x.fundingBps,x.winRatePct].every(Number.isFinite)||x.feesBps<=0||x.winRatePct<0||x.winRatePct>100||!close(x.grossMeanBps*n+x.fundingBps-x.feesBps,x.netCumulativeBps,tol)||!close(x.netMeanBps*n,x.netCumulativeBps,tol))throw Error("ACCOUNTING_IDENTITY");}
 }
 for(const d of dirs){const x=a[d],y=b[d];if(!close(x.grossMeanBps,y.grossMeanBps)||!close(x.fundingBps,y.fundingBps)||!close(y.feesBps,2.5*x.feesBps,3e-6)||!close(x.netCumulativeBps-y.netCumulativeBps,y.feesBps-x.feesBps,3e-6))throw Error("COST_SCALING");
 const gross=x.grossMeanBps*n,funding=x.fundingBps,turnover=x.feesBps/10,pre=gross+funding;
 rows.push({pair:p.pair,direction:d,window:["H1","Q3","Q4"][i],count:n,grossBpsSum:gross,fundingBpsSum:funding,turnoverSum:turnover,preCostMeanBps:pre/n,fee10MeanBps:x.feesBps/n,fee25MeanBps:y.feesBps/n,net10MeanBps:x.netCumulativeBps/n,net25MeanBps:y.netCumulativeBps/n,breakEvenBpsPerSide:pre>0?pre/turnover:null});
 }
 }
 }
 const pooled=pairs.flatMap(pair=>dirs.map(direction=>{const r=rows.filter(x=>x.pair===pair&&x.direction===direction),sum=k=>r.reduce((s,x)=>s+x[k],0),n=sum("count"),gross=sum("grossBpsSum"),funding=sum("fundingBpsSum"),turnover=sum("turnoverSum"),pre=gross+funding;return {pair,direction,count:n,grossMeanBps:gross/n,fundingMeanBps:funding/n,preCostMeanBps:pre/n,fee10MeanBps:10*turnover/n,net10MeanBps:(pre-10*turnover)/n,net25MeanBps:(pre-25*turnover)/n,breakEvenBpsPerSide:pre>0?pre/turnover:null,worstWindowPreCostBps:Math.min(...r.map(x=>x.preCostMeanBps)),positivePreCostWindows:r.filter(x=>x.preCostMeanBps>0).length,positiveBaseWindows:r.filter(x=>x.net10MeanBps>0).length,positiveStressWindows:r.filter(x=>x.net25MeanBps>0).length};}));
 return {classification:"RETROSPECTIVE_COST_ATTRIBUTION_ONLY",rows,pooled,metrics:{windows:rows.length,positivePreCost:rows.filter(x=>x.preCostMeanBps>0).length,positiveBase:rows.filter(x=>x.net10MeanBps>0).length,positiveStress:rows.filter(x=>x.net25MeanBps>0).length,positivePooledPreCost:pooled.filter(x=>x.preCostMeanBps>0).length,positivePooledBase:pooled.filter(x=>x.net10MeanBps>0).length,positivePooledStress:pooled.filter(x=>x.net25MeanBps>0).length,stablePositivePreCost:pooled.filter(x=>x.positivePreCostWindows===3).length},status:"WAIT",selectedStrategy:null,probability:null,independentValidation:false,paperAuthorized:false,liveAuthorized:false};
}
