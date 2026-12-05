// Q038A source preflight only; no signal or trade authority.
export function validate(a){
 const start=Date.UTC(2026,10,20),end=Date.UTC(2026,10,23)-1,H=3600000,S=["BTCUSDT","ETHUSDT","SOLUSDT"],q=.00005,eps=1e-12,ok=(x,m)=>{if(!x)throw Error(m)},decimal=x=>typeof x==="string"&&/^\d+\.\d{4}$/.test(x)&&Number.isFinite(Number(x));
 ok(a?.startTime===start&&a.endTime===end&&Array.isArray(a.records)&&a.records.length===3&&new Set(a.records.map(r=>r.symbol)).size===3,"WINDOW_UNIVERSE");
 const summaries=[];
 for(const symbol of S){const r=a.records.find(x=>x.symbol===symbol),rows=r?.result?.structuredContent?.result;ok(Array.isArray(rows)&&rows.length===72&&!r.error&&!r.result.isError,"SOURCE "+symbol);const values=[];let maxResidual=0;
 rows.forEach((x,i)=>{ok(x.symbol===symbol&&x.timestamp===start+i*H&&[x.longAccount,x.shortAccount,x.longShortRatio].every(decimal),"ROW "+symbol+" "+i);const l=Number(x.longAccount),s=Number(x.shortAccount),v=Number(x.longShortRatio);ok(l>0&&l<=1&&s>0&&s<=1&&v>0&&Math.abs(l+s-1)<=.00010001,"FRACTIONS");const lo=Math.max(0,l-q)/(s+q),hi=s>q?(l+q)/(s-q):Infinity;ok(v+q+eps>=lo&&v-q-eps<=hi,"ROUNDING "+symbol+" "+i);maxResidual=Math.max(maxResidual,Math.abs(v-l/s));values.push(l);});
 summaries.push({symbol,count:rows.length,first:rows[0].timestamp,last:rows.at(-1).timestamp,longAccountMin:Math.min(...values),longAccountMax:Math.max(...values),longAccountMean:values.reduce((a,b)=>a+b,0)/values.length,maxRatioResidual:maxResidual});}
 return {classification:"STRUCTURAL_SOURCE_PASS_ONLY",rows:summaries.reduce((a,b)=>a+b.count,0),summaries,publicationTimingVerified:false,independentSourceVerified:false,liquidationEvidence:false,executionAuthorized:false,holdoutActivated:false};
}
