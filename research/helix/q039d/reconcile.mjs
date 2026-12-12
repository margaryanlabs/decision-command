// Q039D exact nominal timestamp reconciliation; no alpha or trading authority.
export function reconcile(csv,raw){
 const H=300000,T=Date.UTC(2026,10,20),E=T+288*H,ok=(v,m)=>{if(!v)throw Error(m)},num=x=>typeof x==="string"&&x.trim()!==""&&Number.isFinite(Number(x))&&Number(x)>0;
 const lines=csv.trimEnd().split(/\r?\n/),header="create_time,symbol,sum_open_interest,sum_open_interest_value,count_toptrader_long_short_ratio,sum_toptrader_long_short_ratio,count_long_short_ratio,sum_taker_long_short_vol_ratio";
 ok(lines.shift()===header&&lines.length===288,"CSV_SCHEMA");
 const m=new Map();
 for(const line of lines){const x=line.split(","),t=Date.parse(x[0].replace(" ","T")+"Z");ok(x.length===8&&x[1]==="BTCUSDT"&&x.slice(2).every(num)&&Number.isSafeInteger(t)&&t>=T&&t<E&&(t-T)%H===0&&!m.has(t),"CSV_ROW");m.set(t,x);}
 ok(m.size===288,"CSV_GRID");
 ok(raw.args.symbol==="BTCUSDT"&&raw.args.period==="5m"&&raw.args.startTime===T&&raw.args.endTime===E-1&&raw.args.limit===288&&raw.records.length===2,"REQUEST");
 const reports=[];
 for(const kind of ["global","taker"]){
 const a=raw.records.find(x=>x.kind===kind),rs=a?.result?.structuredContent?.result;ok(Array.isArray(rs)&&rs.length===288&&!a.error&&!a.result.isError,"REST_SOURCE "+kind);
 const seen=new Set(),diffs=[];let maxArithmeticResidual=0;
 for(const x of rs){
 const t=x.timestamp,v=kind==="global"?x.longShortRatio:x.buySellRatio;ok(Number.isSafeInteger(t)&&t%H===0&&!seen.has(t)&&num(v),"REST_ROW "+kind);seen.add(t);
 if(kind==="global"){ok(x.symbol==="BTCUSDT"&&num(x.longAccount)&&num(x.shortAccount)&&Math.abs(Number(x.longAccount)+Number(x.shortAccount)-1)<=.00010001,"GLOBAL_FIELDS");}
 else {ok(num(x.buyVol)&&num(x.sellVol),"TAKER_FIELDS");maxArithmeticResidual=Math.max(maxArithmeticResidual,Math.abs(Number(v)-Number(x.buyVol)/Number(x.sellVol)));}
 if(m.has(t)){const c=Number(m.get(t)[kind==="global"?6:7]),r=Number(v);diffs.push({t,csv:c,rest:r,abs:Math.abs(c-r),relative:Math.abs(c-r)/r});}
 }
 const missing=[...m.keys()].filter(t=>!seen.has(t)).sort((a,b)=>a-b),outside=[...seen].filter(t=>!m.has(t)).sort((a,b)=>a-b);const sorted=[...seen].sort((a,b)=>a-b);
 const regularGrid=sorted.every((t,i)=>i===0||t-sorted[i-1]===H);
 reports.push({kind,returned:rs.length,first:sorted[0],last:sorted.at(-1),regularGrid,overlap:diffs.length,missing,outside,exactMatches:diffs.filter(x=>x.csv===x.rest).length,withinHalfFourDecimalQuantum:diffs.filter(x=>x.abs<=.00005+1e-12).length,maxAbs:Math.max(...diffs.map(x=>x.abs)),meanAbs:diffs.reduce((s,x)=>s+x.abs,0)/diffs.length,maxRelative:Math.max(...diffs.map(x=>x.relative)),maxArithmeticResidual:kind==="taker"?maxArithmeticResidual:null,diffs});
 }
 return {classification:"PROVISIONAL_RECONCILIATION_ONLY",csvRows:m.size,reports,officialZipVerified:false,publicationTimingVerified:false,executionAuthorized:false,holdoutActivated:false};
}
