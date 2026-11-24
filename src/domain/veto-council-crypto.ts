/** Source-bound completed daily USD spot observations. No cross-venue fallback. */
import type {ResearchSeries} from "./veto-multi-asset-research.ts";
type Venue="kraken"|"coinbase";
type Result={ok:true;series:ResearchSeries}|{ok:false};
const ids=["CRYPTO_CLOSE","CRYPTO_RETURN20","CRYPTO_VOL20"] as const;
type Receipt={id:typeof ids[number];status:"OBSERVED"|"UNAVAILABLE";source:string;sourceUrl:string|null;period:string|null;retrievedAt:string|null;value:number|null;unit:string|null;detail:string|null};
const DAY=86400000;
export function councilCryptoReceipts(result:Result|null,symbol:string,venue:Venue,now:number):Receipt[]{
  const source=venue==="kraken"?"Kraken Spot":"Coinbase Exchange Spot";
  const blank=():Receipt[]=>ids.map(id=>({id,status:"UNAVAILABLE",source,sourceUrl:null,period:null,retrievedAt:null,value:null,unit:null,detail:null}));
  if(!result?.ok||!Number.isSafeInteger(now)||now<=0||! /^[A-Z0-9]{2,20}$/.test(symbol))return blank();
  const s=result.series,provider=venue==="kraken"?"KRAKEN_PUBLIC":"COINBASE_PUBLIC",host=venue==="kraken"?"docs.kraken.com":"docs.cdp.coinbase.com";
  if(s.symbol!==symbol||s.instrument.symbol!==symbol||s.instrument.venue!==source||s.instrument.kind!=="crypto_spot"||s.instrument.currency!=="USD"||s.assetClass!=="crypto"||s.interval!=="1day"||s.kind!=="OHLC"||s.source!==provider)return blank();
  try{const u=new URL(s.sourceUrl);if(u.protocol!=="https:"||u.hostname!==host||u.username||u.password||u.port)return blank();}catch{return blank();}
  const retrieved=Date.parse(s.retrievedAt);
  if(!Number.isFinite(retrieved)||retrieved>now||now-retrieved>600000||s.points.length<1||s.points.length>800)return blank();
  const points=s.points.slice(-21),last=points.at(-1)!;
  if(points.some((p,i)=>!Number.isSafeInteger(p.timeMs)||p.timeMs<=0||p.timeMs%DAY!==0||p.timeMs+DAY>now||p.date!==new Date(p.timeMs).toISOString().slice(0,10)||!Number.isFinite(p.close)||p.close<=0||(i>0&&p.timeMs<=points[i-1]!.timeMs))||now-last.timeMs>3*DAY)return blank();
  let change:number|null=null,vol:number|null=null;
  if(points.length===21&&points.every((p,i)=>i===0||p.timeMs-points[i-1]!.timeMs===DAY)){
    change=(last.close/points[0]!.close-1)*100;
    const returns=points.slice(1).map((p,i)=>Math.log(p.close/points[i]!.close)*100);
    const mean=returns.reduce((a,b)=>a+b,0)/returns.length;
    vol=Math.sqrt(returns.reduce((a,b)=>a+(b-mean)**2,0)/returns.length);
  }
  const values=[last.close,change,vol];
  return blank().map((r,i)=>{
    const value=values[i];if(value==null||!Number.isFinite(value))return r;
    return {...r,status:"OBSERVED",sourceUrl:s.sourceUrl,period:last.date,retrievedAt:s.retrievedAt,value,unit:i===0?"USD close":i===1?"% 20-day return":"% daily log-return SD",detail:symbol+"/USD"};
  });
}
