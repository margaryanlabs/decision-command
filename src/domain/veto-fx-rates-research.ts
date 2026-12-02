import {ecbCrossRate,isEcbReferencePair} from "./veto-multi-asset-research.ts";
import type {FinancialContextV1} from "./veto-financial-context";

/** Trusted archive projections only; raw verification and rights are upstream.
 * ECB daily references are not executable quotes. Treasury par yields are not
 * zero-coupon yields, bond prices, or central-bank policy rates.
 */
const day=86400000;
const clock=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=day&&n<=4102444800000;
const hash=(s:unknown):s is string=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const finite=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n);
const isoDay=(s:unknown):s is string=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
type FxRow={date:string;rates:Readonly<Record<string,number>>};
type FxArchive={instrumentId:string;receiptId:string;source:"ECB_REFERENCE";availableMs:number;observedMs:number;rows:FxRow[]};
type FxResult={version:"fx-research-v1";state:"OBSERVED"|"UNAVAILABLE";reason:string;instrumentId:string|null;receiptId:string|null;
 date:string|null;rate:number|null;baseCurrency:string|null;quoteCurrency:string|null;changePct:number|null;priceBasis:"ECB_DAILY_REFERENCE";authorizesTrade:false};

export function researchFx(context:FinancialContextV1,e:FxArchive|null):FxResult{
 const i=context?.instrument;
 const valid=context?.version==="financial-context-v1"&&context.authorizesTrade===false&&i?.kind==="fx_pair"&&
  typeof i.symbol==="string"&&isEcbReferencePair(i.symbol)&&i.baseCurrency===i.symbol.slice(0,3)&&i.currency===i.symbol.slice(3)&&
  i.id==="fx:otc:"+i.baseCurrency+"-"+i.currency&&clock(context.cutoffMs);
 const blank:FxResult={version:"fx-research-v1",state:"UNAVAILABLE",reason:"INVALID_SCOPE",instrumentId:valid?i.id:null,
  receiptId:null,date:null,rate:null,baseCurrency:valid?i.baseCurrency:null,quoteCurrency:valid?i.currency:null,
  changePct:null,priceBasis:"ECB_DAILY_REFERENCE",authorizesTrade:false};
 if(!valid)return blank;
 if(!e)return {...blank,reason:"MISSING_EVIDENCE"};
 const o=context.observation;
 if(context.dataState!=="OBSERVED"||o?.source!=="ECB_REFERENCE"||o.observationKind!=="REFERENCE"||o.interval!==null||
  e.source!==o.source||e.instrumentId!==i.id||o.instrumentId!==i.id||!hash(e.receiptId)||e.receiptId!==o.evidenceId||
  !clock(e.observedMs)||!clock(e.availableMs)||e.observedMs!==o.observedMs||e.availableMs!==o.availableMs||
  e.availableMs<e.observedMs||e.availableMs>context.cutoffMs||context.cutoffMs-e.observedMs>7*day||
  context.cutoffMs-e.availableMs>2*day)return {...blank,reason:"UNVERIFIED_RECEIPT"};
 if(!Array.isArray(e.rows)||e.rows.length<1||e.rows.length>800)return {...blank,reason:"INVALID_SERIES"};
 let previous=0;const rates:{date:string;time:number;rate:number}[]=[];
 for(const row of e.rows){
  if(!row||!isoDay(row.date)||!row.rates||typeof row.rates!=="object"||Array.isArray(row.rates))return {...blank,reason:"INVALID_SERIES"};
  const time=Date.parse(row.date);
  if(time<=previous||time>e.observedMs)return {...blank,reason:"INVALID_SERIES"};
  previous=time;
  // No carry-forward: both non-EUR legs must be own fields on this date.
  if([i.baseCurrency,i.currency].some(c=>c!=="EUR"&&(!c||!Object.hasOwn(row.rates,c))))return {...blank,reason:"INVALID_SERIES"};
  const rate=ecbCrossRate(i.symbol,row.rates);
  if(!finite(rate)||rate<=0)return {...blank,reason:"INVALID_SERIES"};
  rates.push({date:row.date,time,rate});
 }
 const last=rates.at(-1),prior=rates.at(-2);
 if(!last||last.time!==e.observedMs)return {...blank,reason:"INVALID_SERIES"};
 const change=prior&&last.time-prior.time<=7*day?(last.rate/prior.rate-1)*100:null;
 return {...blank,state:"OBSERVED",reason:"NONE",receiptId:e.receiptId,date:last.date,rate:last.rate,
  changePct:finite(change)?change:null};
}

/** Dedicated macro scope: consume the existing verified global_context.join
 * Treasury fact, never parse or re-fetch XML here. No standalone bond coverage.
 */
type TreasuryFact={source:"treasury_yields";metric:"US_TREASURY_10Y_2Y";observation_period:string;captured_ms:number;available_at_ms:number;
 evidence_id:string;quality:"VALIDATED_SOURCE_SCHEMA";values:{ten_year_pct:string;two_year_pct:string;spread_bps:string}};
type TreasuryScope={asOfMs:number;artifactId:string;fact:TreasuryFact|null};
type CurveResult={version:"treasury-curve-v1";state:"OBSERVED"|"UNAVAILABLE";reason:string;asOfMs:number|null;
 artifactId:string|null;receiptId:string|null;date:string|null;twoYearPct:number|null;tenYearPct:number|null;
 spreadBps:number|null;shape:"INVERTED"|"FLAT"|"POSITIVE"|null;basis:"US_TREASURY_PAR_YIELDS";authorizesTrade:false};
const decimal=(v:unknown)=>typeof v==="string"&&/^-?\d+(?:\.\d+)?$/.test(v)&&v.length<=32?Number(v):NaN;

export function researchTreasuryCurve(scope:TreasuryScope):CurveResult{
 const valid=clock(scope?.asOfMs)&&hash(scope.artifactId);
 const blank:CurveResult={version:"treasury-curve-v1",state:"UNAVAILABLE",reason:"INVALID_SCOPE",asOfMs:valid?scope.asOfMs:null,
  artifactId:valid?scope.artifactId:null,receiptId:null,date:null,twoYearPct:null,tenYearPct:null,spreadBps:null,shape:null,
  basis:"US_TREASURY_PAR_YIELDS",authorizesTrade:false};
 if(!valid)return blank;
 const f=scope.fact;
 if(!f)return {...blank,reason:"MISSING_EVIDENCE"};
 if(f.source!=="treasury_yields"||f.metric!=="US_TREASURY_10Y_2Y"||f.quality!=="VALIDATED_SOURCE_SCHEMA"||
  !hash(f.evidence_id)||!isoDay(f.observation_period)||!clock(f.captured_ms)||f.available_at_ms!==f.captured_ms||
  Date.parse(f.observation_period)>f.captured_ms||f.captured_ms>scope.asOfMs||
  scope.asOfMs-f.captured_ms>2*day||scope.asOfMs-Date.parse(f.observation_period)>8*day)
  return {...blank,reason:"UNVERIFIED_RECEIPT"};
 const two=decimal(f.values?.two_year_pct),ten=decimal(f.values?.ten_year_pct),claimed=decimal(f.values?.spread_bps);
 const spread=(ten-two)*100;
 if(![two,ten,claimed].every(Number.isFinite)||two< -10||ten< -10||two>50||ten>50||Math.abs(spread-claimed)>1e-7)
  return {...blank,reason:"INVALID_YIELDS"};
 const bps=Math.round(spread*1e8)/1e8;
 return {...blank,state:"OBSERVED",reason:"NONE",receiptId:f.evidence_id,date:f.observation_period,twoYearPct:two,tenYearPct:ten,
  spreadBps:bps,shape:bps<0?"INVERTED":bps>0?"POSITIVE":"FLAT"};
}
