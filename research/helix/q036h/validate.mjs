// Q036H source admission only; no signals or returns.
export function validate(raw){
 const H=3600000,start=Date.UTC(2026,10,20),end=Date.UTC(2026,10,23)-1,S=["BTCUSDT","ETHUSDT","SOLUSDT"],ok=(v,m)=>{if(!v)throw Error(m)},num=x=>(typeof x==="number"||typeof x==="string"&&x.trim()!=="")&&Number.isFinite(Number(x));
 ok(raw.startTime===start&&raw.endTime===end&&Array.isArray(raw.records)&&raw.records.length===6,"WINDOW");
 const reports=[],seen=new Set();
 for(const r of raw.records){const key=r.symbol+"/"+r.type;ok(S.includes(r.symbol)&&["oi","basis"].includes(r.type)&&!seen.has(key),"IDENTITY");seen.add(key);ok(r.error===null&&Array.isArray(r.result)&&r.result.length===72,"COVERAGE "+key);
 let maxBasisResidualBps=0,maxRateResidualBps=0;
 for(const [i,x] of r.result.entries()){ok(x.timestamp===start+i*H,"TIMESTAMP "+key+" "+i);
 if(r.type==="oi"){ok(x.symbol===r.symbol&&[x.sumOpenInterest,x.sumOpenInterestValue].every(v=>num(v)&&Number(v)>0),"OI "+key);}
 else {ok(x.pair===r.symbol&&x.contractType==="PERPETUAL"&&[x.indexPrice,x.futuresPrice,x.basis,x.basisRate].every(num)&&Number(x.indexPrice)>0&&Number(x.futuresPrice)>0,"BASIS "+key);
 const idx=Number(x.indexPrice),price=Number(x.futuresPrice),basis=Number(x.basis),rate=Number(x.basisRate),br=Math.abs(basis-(price-idx))/idx*10000,rr=Math.abs(rate-(price-idx)/idx)*10000;ok(br<=1+1e-9&&rr<=1+1e-9,"BASIS_RECONCILIATION "+key+" "+i);maxBasisResidualBps=Math.max(maxBasisResidualBps,br);maxRateResidualBps=Math.max(maxRateResidualBps,rr);}
 }
 reports.push({symbol:r.symbol,type:r.type,count:72,first:r.result[0].timestamp,last:r.result.at(-1).timestamp,...(r.type==="basis"?{maxBasisResidualBps,maxRateResidualBps}:{})});}
 return {classification:"PRE_WINDOW_SOURCE_STRUCTURE_ONLY",reports,totalRows:432,pairedHours:216,externalSourcesVerified:false,causalAvailabilityVerified:false,liquidationCaptureVerified:false,holdoutActivated:false,executionAuthorized:false};
}
