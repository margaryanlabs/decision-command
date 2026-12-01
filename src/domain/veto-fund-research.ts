import type {FinancialContextV1} from "./veto-financial-context";

/** Long-only, unleveraged, direct holdings research. Inputs must originate
 * from a trusted, rights-admitted archived fund adapter, never client claims.
 * No inferred holdings, renormalization, derivative look-through or price forecasts.
 */
type Holding={id:string;weight:number;sector:string|null};
type FundEvidence={instrumentId:string;receiptId:string;source:string;observedMs:number;availableMs:number;
 coverage:"FULL"|"PARTIAL";basis:"NET_ASSETS_LONG_ONLY";holdings:Holding[];expenseRatio:number|null};
type Reason="NONE"|"INVALID_SCOPE"|"MISSING_EVIDENCE"|"UNVERIFIED_RECEIPT"|"INVALID_HOLDINGS";
export type FundResearch={version:"fund-research-v1";state:"OBSERVED"|"PARTIAL"|"UNAVAILABLE";reason:Reason;
 instrumentId:string|null;receiptId:string|null;observedMs:number|null;cutoffMs:number|null;
 coveredWeight:number|null;unreportedWeight:number|null;holdingCount:number|null;topHoldings:Holding[];
 topTenWeight:number|null;directHoldingHhi:number|null;effectiveHoldings:number|null;
 sectorWeights:{sector:string;weight:number}[];unclassifiedWeight:number|null;
 expenseRatio:number|null;authorizesTrade:false};
const finite=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
const label=(v:unknown):v is string=>typeof v==="string"&&v.length>=1&&v.length<=120&&v.trim()===v&&!/[\u0000-\u001f\u007f]/.test(v);

export function researchFund(context:FinancialContextV1,e:FundEvidence|null):FundResearch{
 const valid=context?.version==="financial-context-v1"&&context.authorizesTrade===false&&
  context.instrument?.kind==="etf"&&typeof context.instrument.id==="string"&&context.instrument.id.length>0&&
  Number.isSafeInteger(context.cutoffMs)&&context.cutoffMs>0&&context.cutoffMs<=4102444800000;
 const blank:FundResearch={version:"fund-research-v1",state:"UNAVAILABLE",reason:"INVALID_SCOPE",
  instrumentId:valid?context.instrument.id:null,receiptId:null,observedMs:null,cutoffMs:valid?context.cutoffMs:null,
  coveredWeight:null,unreportedWeight:null,holdingCount:null,topHoldings:[],topTenWeight:null,directHoldingHhi:null,effectiveHoldings:null,
  sectorWeights:[],unclassifiedWeight:null,expenseRatio:null,authorizesTrade:false};
 if(!valid)return blank;
 if(!e)return {...blank,reason:"MISSING_EVIDENCE"};
 const obs=context.observation;
 if(context.dataState!=="OBSERVED"||obs?.observationKind!=="FILING"||!label(obs.source)||
  obs.instrumentId!==context.instrument.id||e.instrumentId!==context.instrument.id||e.source!==obs.source||
  typeof e.receiptId!=="string"||!/^[a-f0-9]{64}$/.test(e.receiptId)||e.receiptId!==obs.evidenceId||
  e.availableMs!==obs.availableMs||e.observedMs!==obs.observedMs||!Number.isSafeInteger(e.availableMs)||
  !Number.isSafeInteger(e.observedMs)||e.observedMs<0||e.availableMs<e.observedMs||e.availableMs>context.cutoffMs)
  return {...blank,reason:"UNVERIFIED_RECEIPT"};
 if(e.basis!=="NET_ASSETS_LONG_ONLY"||!["FULL","PARTIAL"].includes(e.coverage)||!Array.isArray(e.holdings)||
  e.holdings.length<1||e.holdings.length>10000||(e.expenseRatio!==null&&(!finite(e.expenseRatio)||e.expenseRatio<0||e.expenseRatio>1)))
  return {...blank,reason:"INVALID_HOLDINGS"};
 const seen=new Set<string>(),sectors=new Map<string,number>();let total=0,unclassified=0,hhi=0;
 const rows:Holding[]=[];
 for(const h of e.holdings){
  if(!h||!label(h.id)||seen.has(h.id)||!finite(h.weight)||h.weight<=0||h.weight>1||(h.sector!==null&&!label(h.sector)))
   return {...blank,reason:"INVALID_HOLDINGS"};
  seen.add(h.id);total+=h.weight;hhi+=h.weight*h.weight;
  if(h.sector===null)unclassified+=h.weight;
  else sectors.set(h.sector,(sectors.get(h.sector)??0)+h.weight);
  rows.push({id:h.id,weight:h.weight,sector:h.sector});
 }
 // Tiny floating-point tolerance only; materially incomplete full snapshots fail.
 if(total>1+1e-9||(e.coverage==="FULL"&&Math.abs(total-1)>1e-9)||(e.coverage==="PARTIAL"&&total>=1-1e-9))
  return {...blank,reason:"INVALID_HOLDINGS"};
 const full=e.coverage==="FULL",top=rows.sort((a,b)=>b.weight-a.weight||a.id.localeCompare(b.id)).slice(0,10);
 return {...blank,state:full?"OBSERVED":"PARTIAL",reason:"NONE",receiptId:e.receiptId,observedMs:e.observedMs,
  coveredWeight:Math.min(total,1),unreportedWeight:Math.max(0,1-total),holdingCount:rows.length,topHoldings:top,
  topTenWeight:full?top.reduce((n,h)=>n+h.weight,0):null,directHoldingHhi:full?hhi:null,effectiveHoldings:full?1/hhi:null,
  sectorWeights:[...sectors].map(([sector,weight])=>({sector,weight})).sort((a,b)=>b.weight-a.weight||a.sector.localeCompare(b.sector)),
  unclassifiedWeight:unclassified,expenseRatio:e.expenseRatio};
}
