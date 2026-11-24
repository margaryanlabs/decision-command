import {councilCryptoReceipts} from "./veto-council-crypto.ts";
import type {ResearchSeries} from "./veto-multi-asset-research.ts";
type Venue="kraken"|"coinbase";
type Result={ok:true;series:ResearchSeries}|{ok:false};
const ids=["RISK_CORRELATION20","RISK_DRAWDOWN20","RISK_STRESS","RISK_CONCENTRATION"] as const;
type Receipt={id:typeof ids[number];status:"OBSERVED"|"UNAVAILABLE";source:string;sourceUrl:string|null;period:string|null;retrievedAt:string|null;value:number|null;unit:string|null;detail:string|null};
export function councilPortfolioRisk(a:Result|null,b:Result|null,first:string,second:string,venue:Venue,weight:number,now:number):Receipt[]{
  const source=venue==="kraken"?"Kraken Spot":"Coinbase Exchange Spot";
  const blank=():Receipt[]=>ids.map(id=>({id,status:"UNAVAILABLE",source,sourceUrl:null,period:null,retrievedAt:null,value:null,unit:null,detail:null}));
  if(first===second||!Number.isInteger(weight)||weight<1||weight>99||!a?.ok||!b?.ok)return blank();
  const ra=councilCryptoReceipts(a,first,venue,now),rb=councilCryptoReceipts(b,second,venue,now);
  if(ra.some(r=>r.status!=="OBSERVED")||rb.some(r=>r.status!=="OBSERVED"))return blank();
  const ap=a.series.points.slice(-21),bp=b.series.points.slice(-21);
  if(ap.length!==21||bp.length!==21||ap.some((p,i)=>p.timeMs!==bp[i]!.timeMs))return blank();
  const x=ap.slice(1).map((p,i)=>Math.log(p.close/ap[i]!.close));
  const y=bp.slice(1).map((p,i)=>Math.log(p.close/bp[i]!.close));
  const mx=x.reduce((s,n)=>s+n,0)/20,my=y.reduce((s,n)=>s+n,0)/20;
  const vx=x.reduce((s,n)=>s+(n-mx)**2,0),vy=y.reduce((s,n)=>s+(n-my)**2,0);
  const corr=vx>1e-24&&vy>1e-24?Math.max(-1,Math.min(1,x.reduce((s,n,i)=>s+(n-mx)*(y[i]!-my),0)/Math.sqrt(vx*vy))):null;
  const w=weight/100;
  let peak=1,dd=0;
  for(let i=0;i<21;i++){
    const value=w*ap[i]!.close/ap[0]!.close+(1-w)*bp[i]!.close/bp[0]!.close;
    peak=Math.max(peak,value);dd=Math.min(dd,value/peak-1);
  }
  const values=[corr,dd*100,-20*w-10*(1-w),Math.max(weight,100-weight)];
  const detail=first+"/USD "+weight+"% | "+second+"/USD "+(100-weight)+"%";
  const units=["Pearson log returns","% max drawdown","% shock -20/-10","% largest initial weight"];
  return blank().map((r,i)=>{
    const value=values[i];if(value==null||!Number.isFinite(value))return r;
    return {...r,status:"OBSERVED",sourceUrl:a.series.sourceUrl,period:ap.at(-1)!.date,retrievedAt:new Date(Math.max(Date.parse(a.series.retrievedAt),Date.parse(b.series.retrievedAt))).toISOString(),value,unit:units[i]!,detail};
  });
}
