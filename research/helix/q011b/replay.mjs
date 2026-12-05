import {pairDiagnostic} from "../q011a/statistical.mjs";
export function replayPair(a,b,start,end,diagnose=pairDiagnostic){
 const H=14400000;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start%H||end%H||end<=start)throw Error("Invalid window");
 const A=a.bars.filter(x=>x.t>=start&&x.t<end),B=b.bars.filter(x=>x.t>=start&&x.t<end);
 if(A.length!==(end-start)/H||B.length!==A.length||A.some((x,i)=>x.t!==start+i*H||B[i].t!==x.t||![x.open,x.close,B[i].open,B[i].close].every(v=>Number.isFinite(v)&&v>0)))throw Error("Invalid synchronized history");
 const events=[];
 for(let i=122;i+6<A.length;){
  const d=diagnose(A.slice(i-122,i),B.slice(i-122,i),A[i].t);
  if(d.reason!=="RESIDUAL_ANOMALY_UNVALIDATED"){i++;continue;}
  if(!(Number.isFinite(d.beta)&&d.beta>0&&Number.isFinite(d.z)&&Math.abs(d.z)>=2))throw Error("Invalid signal");
  const j=i+6,entry=A[i].t,exit=A[j].t,sign=Math.sign(d.z),qa=sign*d.beta/(1+d.beta)/A[i].open,qb=-sign/(1+d.beta)/B[i].open;
  const gross=qa*(A[j].open-A[i].open)+qb*(B[j].open-B[i].open);
  const funding=(data,q)=>data.events.filter(e=>e.t>entry&&e.t<=exit).reduce((s,e)=>s-q*e.mark*e.rate,0);
  const f=funding(a,qa)+funding(b,qb),turnover=Math.abs(qa)*(A[i].open+A[j].open)+Math.abs(qb)*(B[i].open+B[j].open);
  if(![gross,f,turnover].every(Number.isFinite))throw Error("Invalid event economics");
  events.push({entry,exit,z:d.z,beta:d.beta,gross,funding:f,turnover});i=j;
 }
 const summary=(direction,bps)=>{const n=events.length,sum=fn=>events.reduce((s,e)=>s+fn(e),0),gross=sum(e=>direction*e.gross),funding=sum(e=>direction*e.funding),fees=sum(e=>e.turnover*bps/10000),net=gross+funding-fees;const round=x=>+x.toFixed(6);return {count:n,grossMeanBps:n?round(gross*10000/n):null,netMeanBps:n?round(net*10000/n):null,netCumulativeBps:round(net*10000),feesBps:round(fees*10000),fundingBps:round(funding*10000),winRatePct:n?round(100*events.filter(e=>direction*(e.gross+e.funding)-e.turnover*bps/10000>0).length/n):null};};
 return {start,end,events,costs:[10,25].map(bps=>({bps,reversion:summary(1,bps),continuation:summary(-1,bps),cash:{netCumulativeBps:0}})),liveAuthorized:false,paperAuthorized:false};
}
export function runStudy(data){
 const bounds=[Date.UTC(2025,0,1),Date.UTC(2025,6,1),Date.UTC(2025,9,1),Date.UTC(2026,0,1)];
 return ["BTCUSDT/ETHUSDT","BTCUSDT/SOLUSDT","ETHUSDT/SOLUSDT"].map(pair=>{const [a,b]=pair.split("/");return {pair,windows:bounds.slice(0,-1).map((s,i)=>{const {events,...r}=replayPair(data[a],data[b],s,bounds[i+1]);return {...r,eventCount:events.length};})};});
}
