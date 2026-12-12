// Post-hoc sensitivity only; no trading or statistical admission authority.
export function challenge(events){
 const sum=a=>a.reduce((s,x)=>s+x.netBps,0),mean=a=>a.length?sum(a)/a.length:null;
 const stats=a=>({n:a.length,meanBps:mean(a),sumBps:sum(a),wins:a.filter(x=>x.netBps>0).length});
 const sorted=[...events].sort((a,b)=>b.netBps-a.netBps||a.t-b.t||a.symbol.localeCompare(b.symbol));
 const positives=sorted.filter(e=>e.netBps>0),positiveSum=sum(positives);
 const clusters=[];
 for(const e of [...events].sort((a,b)=>a.t-b.t||a.exit-b.exit)){
  const last=clusters.at(-1);
  if(last&&e.t<last.end){last.end=Math.max(last.end,e.exit);last.events.push(e);}
  else clusters.push({start:e.t,end:e.exit,events:[e]});
 }
 const clusterRows=clusters.map(c=>({start:c.start,end:c.end,n:c.events.length,sumBps:sum(c.events),symbols:[...new Set(c.events.map(x=>x.symbol))]}));
 const best=[...clusterRows].sort((a,b)=>b.sumBps-a.sumBps)[0];
 const removeBest=best?events.filter(e=>!(e.t>=best.start&&e.t<best.end)):events;
 return {all:stats(events),top1:sorted[0]??null,top3PositiveShare:positiveSum>0?sum(positives.slice(0,3))/positiveSum:null,withoutTop1:stats(sorted.slice(1)),withoutTop3:stats(sorted.slice(3)),withoutTop5:stats(sorted.slice(5)),leaveSymbolOut:[...new Set(events.map(x=>x.symbol))].sort().map(symbol=>({symbol,...stats(events.filter(e=>e.symbol!==symbol))})),clusters:clusterRows,withoutBestCluster:stats(removeBest),bestCluster:best??null};
}
