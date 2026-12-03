import type {FinancialContextV1} from "./veto-financial-context";
import type {EquityResearch,EquityReport} from "./veto-equity-research";

/** Actuals only. Never label historical growth an analyst-consensus surprise.
 * Trusted projections only; source archive verification remains upstream.
 */
type Change={absolute:number|null;relative:number|null};
type Quarter={start:string;end:string;filed:string;accession:string;filingUrl:string;
 revenueUsd:number;netIncomeUsd:number|null;dilutedEpsUsd:number|null;operatingMargin:number|null;
 grossProfitUsd:number|null;grossMarginGaap:number|null;
 revenueYoy:number|null;netIncomeYoy:Change|null;epsYoy:Change|null;comparisonBasis:"SAME_FILING"|"UNAVAILABLE"};
export type EarningsResearch={version:"earnings-research-v1";state:"OBSERVED"|"UNAVAILABLE";reason:"NONE"|"INVALID_SCOPE"|"UNVERIFIED_REPORT"|"NO_QUARTERS";
 instrumentId:string|null;cutoffMs:number|null;receiptId:string|null;quarters:Quarter[];
 consensus:{state:"UNAVAILABLE";reason:"NO_VERIFIED_CONSENSUS_SOURCE";epsSurprise:null;revenueSurprise:null};authorizesTrade:false};
const day=86400000;
const finite=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x);
const numberOrNull=(x:unknown)=>finite(x)?x:null;
const date=(s:unknown):s is string=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
function change(current:unknown,prior:unknown):Change|null{
 if(!finite(current)||!finite(prior))return null;
 const absolute=current-prior,relative=prior>0?current/prior-1:null;
 return {absolute:numberOrNull(absolute),relative:numberOrNull(relative)};
}
function duration(r:EquityReport){return (Date.parse(r.end)-Date.parse(r.start))/day+1;}

export function researchEarnings(context:FinancialContextV1,equity:EquityResearch|null):EarningsResearch{
 const valid=context?.version==="financial-context-v1"&&context.authorizesTrade===false&&
  context.instrument?.kind==="equity"&&context.instrument.currency==="USD"&&
  typeof context.instrument.id==="string"&&context.instrument.id.length>0&&
  Number.isSafeInteger(context.cutoffMs)&&context.cutoffMs>=day&&context.cutoffMs<=4102444800000;
 const blank:EarningsResearch={version:"earnings-research-v1",state:"UNAVAILABLE",reason:"INVALID_SCOPE",
  instrumentId:valid?context.instrument.id:null,cutoffMs:valid?context.cutoffMs:null,receiptId:null,quarters:[],
  consensus:{state:"UNAVAILABLE",reason:"NO_VERIFIED_CONSENSUS_SOURCE",epsSurprise:null,revenueSurprise:null},authorizesTrade:false};
 if(!valid)return blank;
 const obs=context.observation;
 if(context.dataState!=="OBSERVED"||obs?.source!=="SEC_EDGAR"||obs.observationKind!=="FILING"||
  obs.instrumentId!==context.instrument.id||!Number.isSafeInteger(obs.availableMs)||obs.availableMs<day||obs.availableMs>context.cutoffMs||
  !equity||equity.version!=="equity-research-v1"||equity.state!=="OBSERVED"||equity.authorizesTrade!==false||
  equity.instrumentId!==context.instrument.id||equity.cutoffMs!==context.cutoffMs||typeof equity.receiptId!=="string"||
  !/^[a-f0-9]{64}$/.test(equity.receiptId)||equity.receiptId!==obs.evidenceId||!Array.isArray(equity.quarters)||equity.quarters.length>12)
  return {...blank,reason:"UNVERIFIED_REPORT"};
 const capture=new Date(obs.availableMs).toISOString().slice(0,10);
 const rows=equity.quarters.filter(r=>r&&date(r.start)&&date(r.end)&&date(r.filed)&&r.start<=r.end&&r.end<=r.filed&&r.filed<capture&&
  duration(r)>=65&&duration(r)<=115&&finite(r.values?.revenue)&&r.values.revenue>0);
 if(new Set(rows.map(r=>r.end)).size!==rows.length)return {...blank,reason:"UNVERIFIED_REPORT"};
 const quarters:Quarter[]=rows.slice().sort((a,b)=>b.end.localeCompare(a.end)).map(r=>{
  const peers=rows.filter(p=>p!==r&&p.accession===r.accession&&p.filed===r.filed&&
   (Date.parse(r.end)-Date.parse(p.end))/day>=350&&(Date.parse(r.end)-Date.parse(p.end))/day<=380&&Math.abs(duration(p)-duration(r))<=7);
  const prior=peers.length===1?peers[0]:undefined;
  const comp=r.comparableRevenue;
  const comparable=comp&&date(comp.end)&&finite(comp.change)&&comp.change>-1&&
    (Date.parse(r.end)-Date.parse(comp.end))/day>=350&&(Date.parse(r.end)-Date.parse(comp.end))/day<=380;
  const revenueYoy=comparable?comp.change:null;
  return {start:r.start,end:r.end,filed:r.filed,accession:r.accession,filingUrl:r.filingUrl,
   revenueUsd:r.values.revenue!,netIncomeUsd:numberOrNull(r.values.netIncome),dilutedEpsUsd:numberOrNull(r.values.dilutedEps),
   operatingMargin:numberOrNull(r.ratios.operatingMargin),grossProfitUsd:numberOrNull(r.values.grossProfit),
   grossMarginGaap:numberOrNull(r.ratios.grossMargin),revenueYoy,
   netIncomeYoy:prior?change(r.values.netIncome,prior.values.netIncome):null,
   epsYoy:prior?change(r.values.dilutedEps,prior.values.dilutedEps):null,
   comparisonBasis:comparable||prior?"SAME_FILING":"UNAVAILABLE"};
 });
 return quarters.length?{...blank,state:"OBSERVED",reason:"NONE",receiptId:equity.receiptId,quarters}:{...blank,reason:"NO_QUARTERS"};
}
