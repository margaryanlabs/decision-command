import {analyzeMultiAssetSeries,isEcbReferencePair,type ResearchSeries} from "./veto-multi-asset-research.ts";
import type {TreasuryRatesResult} from "./veto-us-treasury-rates";
const DAY=86400000;
const stamp=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=1e12&&n<=4102444800000;
const hash=(s:unknown)=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const day=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const finite=(n:unknown)=>typeof n==="number"&&Number.isFinite(n)?n:null;
// Current normalized captures from trusted existing adapters, not raw-source archives.
export function projectFxReference(series:ResearchSeries,symbol:string,receiptId:string,now:number){
 const i=series?.instrument,cap=Date.parse(series?.retrievedAt);
 if(!isEcbReferencePair(symbol)||series.symbol!==symbol||i?.symbol!==symbol||i.kind!=="fx_pair"||i.id!=="fx:otc:"+symbol.slice(0,3)+"-"+symbol.slice(3)||i.baseCurrency!==symbol.slice(0,3)||i.currency!==symbol.slice(3)||
 series.source!=="ECB_REFERENCE"||series.kind!=="REFERENCE_CLOSE"||series.assetClass!=="fx"||series.interval!=="1day"||series.adjustment!=="none"||series.sourceUrl!=="https://data.ecb.europa.eu/data/datasets/EXR"||!stamp(now)||!stamp(cap)||cap>now||now-cap>10800000||!hash(receiptId)||!Array.isArray(series.points)||series.points.length<20||series.points.length>120)return null;
 if(series.points.some(p=>!day(p.date)||Date.parse(p.date)!==p.timeMs||p.timeMs>cap||p.open!==null||p.high!==null||p.low!==null||p.volume!==null))return null;
 const last=series.points.at(-1)!;
 if(now-last.timeMs>7*DAY)return null;
 try{
  const r=analyzeMultiAssetSeries(series);
  return {version:"financial-fx-reference-v1",task:"FX_RESEARCH",symbol,instrumentId:i.id,source:"ECB_REFERENCE",captureMs:cap,receiptId,archiveState:"NOT_PERSISTED",receiptBasis:"NORMALIZED_CAPTURE",priceBasis:"ECB_DAILY_REFERENCE",date:last.date,baseCurrency:i.baseCurrency,quoteCurrency:i.currency,rate:r.lastClose,changePct:finite(r.oneObservationReturnPct),return20Pct:finite(r.twentyObservationReturnPct),observations:r.observations,authorizesTrade:false};
 }catch{return null;}
}
export function projectTreasuryReference(r: TreasuryRatesResult,captureMs:number,receiptId:string,now:number){
 if(!r||r.source!=="US_TREASURY_PAR"||!stamp(now)||!stamp(captureMs)||captureMs>now||now-captureMs>5400000||!hash(receiptId)||r.year!==new Date(captureMs).getUTCFullYear()||r.sourceUrl!=="https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve"||!Array.isArray(r.series)||r.series.length<5||r.series.length>379)return null;
 const l=r.series.at(-1),latest=r.latest;
 if(!l||!latest||!day(l.date)||l.date!==latest.date||l.timeMs!==latest.timeMs||Date.parse(l.date)!==l.timeMs||l.timeMs>captureMs||now-l.timeMs>8*DAY)return null;
 const two=finite(l.yields["2Y"]),ten=finite(l.yields["10Y"]);
 if(two===null||ten===null||two< -5||ten< -5||two>30||ten>30||two!==latest.yields["2Y"]||ten!==latest.yields["10Y"])return null;
 const spread=Math.round((ten-two)*10000)/100;
 if(r.spread2s10sBps!==spread)return null;
 return {version:"financial-treasury-reference-v1",task:"TREASURY_CURVE",scope:"US_TREASURY_CURRENT",source:"US_TREASURY_PAR",captureMs,receiptId,archiveState:"NOT_PERSISTED",receiptBasis:"NORMALIZED_CAPTURE",basis:"US_TREASURY_PAR_YIELDS",date:l.date,twoYearPct:two,tenYearPct:ten,spreadBps:spread,shape:spread<0?"INVERTED":spread>0?"POSITIVE":"FLAT",authorizesTrade:false};
}
