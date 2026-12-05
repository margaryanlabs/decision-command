import type {FinancialContextV1} from "./veto-financial-context";
import type {CryptoResearch} from "./veto-crypto-research";
import type {EquityResearch} from "./veto-equity-research";

/** Structured numeric claim verification against trusted adapter projections.
 * The claim is untrusted. Context and projections must be obtained by the
 * server, not supplied by the claimant. A matching hash is not raw-source proof.
 * No natural-language interpretation, source fetching, probability or causality.
 */
type Metric="CRYPTO_CLOSE"|"CRYPTO_RETURN_1H"|"CRYPTO_RETURN_24H"|"SEC_REVENUE"|"SEC_NET_INCOME"|"SEC_DILUTED_EPS";
type Unit="USDT"|"PERCENT"|"USD"|"USD_PER_SHARE";
type Period={kind:"CLOSED_BAR";endMs:number;hours:1|24}|{kind:"FILING";frequency:"ANNUAL"|"QUARTER";start:string;end:string;accession:string};
export type NumericClaim={instrumentId:string;cutoffMs:number;metric:Metric;unit:Unit;period:Period;operator:"EQ"|"GT"|"LT";value:number};
type Result={version:"claim-verification-v1";status:"SUPPORTED"|"CONTRADICTED"|"UNVERIFIABLE";reason:string;
 receiptId:string|null;observedValue:number|null;unit:Unit|null;absoluteTolerance:number|null;authorizesTrade:false};
type Evidence={crypto?:CryptoResearch|null;equity?:EquityResearch|null};
const finite=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
const stamp=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
const hash=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const date=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const hour=3600000;
// Match the existing SEC adapter's inclusive fiscal duration rules.
const filingDuration=(start:string,end:string,frequency:"ANNUAL"|"QUARTER")=>{
 const days=(Date.parse(end)-Date.parse(start))/86400000+1;
 return frequency==="ANNUAL"?days>=350&&days<=380:days>=65&&days<=115;
};

/** Exact comparison of already admitted numeric values, never source admission. */
export function compareClaimValue(operator:NumericClaim["operator"],actual:number,threshold:number):"SUPPORTED"|"CONTRADICTED"|null{
 if(!finite(actual)||!finite(threshold)||!["EQ","GT","LT"].includes(operator))return null;
 return (operator==="EQ"?actual===threshold:operator==="GT"?actual>threshold:actual<threshold)?"SUPPORTED":"CONTRADICTED";
}

export function verifyFinancialClaim(claim:NumericClaim,context:FinancialContextV1,evidence:Evidence):Result{
 const blank:Result={version:"claim-verification-v1",status:"UNVERIFIABLE",reason:"INVALID_CLAIM",receiptId:null,observedValue:null,unit:null,absoluteTolerance:null,authorizesTrade:false};
 if(!claim||typeof claim.instrumentId!=="string"||!stamp(claim.cutoffMs)||!finite(claim.value)||!["EQ","GT","LT"].includes(claim.operator)||!claim.period)
  return blank;
 const metric=claim.metric;
 const crypto=metric==="CRYPTO_CLOSE"||metric==="CRYPTO_RETURN_1H"||metric==="CRYPTO_RETURN_24H";
 const equity=metric==="SEC_REVENUE"||metric==="SEC_NET_INCOME"||metric==="SEC_DILUTED_EPS";
 if(!crypto&&!equity)return {...blank,reason:"UNSUPPORTED_METRIC"};
 const unit:Unit=metric==="CRYPTO_CLOSE"?"USDT":crypto?"PERCENT":metric==="SEC_DILUTED_EPS"?"USD_PER_SHARE":"USD";
 if(claim.unit!==unit)return {...blank,reason:"UNIT_MISMATCH"};
 const o=context?.observation,i=context?.instrument;
 if(context?.version!=="financial-context-v1"||context.authorizesTrade!==false||context.cutoffMs!==claim.cutoffMs||
  i?.id!==claim.instrumentId||context.dataState!=="OBSERVED"||!o||o.instrumentId!==i.id||
  !hash(o.evidenceId)||!stamp(o.observedMs)||!stamp(o.availableMs)||o.observedMs>o.availableMs||o.availableMs>claim.cutoffMs)
  return {...blank,reason:"CONTEXT_MISMATCH"};
 const p=claim.period;
 let observed:unknown=null;
 if(crypto){
  const c=evidence?.crypto,s=c?.snapshot;
  if(i.kind!=="crypto_spot"||i.venue!=="Binance.US Spot"||i.currency!=="USDT"||
    !["BTC","ETH","SOL"].includes(i.symbol)||i.id!=="spot:binance_us:"+i.symbol+"USDT"||
    o.source!=="binance_us_spot_klines"||o.observationKind!=="CLOSED_BAR"||o.interval!=="1h"||
    o.observedMs%hour!==0||claim.cutoffMs-o.observedMs>=2*hour||
    !c||c.version!=="crypto-research-v1"||c.state!=="OBSERVED"||c.authorizesTrade!==false||
    c.instrumentId!==i.id||c.receiptId!==o.evidenceId||c.cutoffMs!==claim.cutoffMs||!s||s.observedMs!==o.observedMs)
    return {...blank,reason:"EVIDENCE_MISMATCH"};
  if(p.kind!=="CLOSED_BAR"||p.endMs!==o.observedMs||p.hours!==(metric==="CRYPTO_RETURN_24H"?24:1))return {...blank,reason:"PERIOD_MISMATCH"};
  observed=metric==="CRYPTO_CLOSE"?s.close:metric==="CRYPTO_RETURN_1H"?s.return1h:s.return24h;
  if(!finite(observed)||(metric==="CRYPTO_CLOSE"?observed<=0:observed<=-100))return {...blank,reason:"MISSING_VALUE"};
 }else{
  const e=evidence?.equity;
  if(!["equity","depositary_receipt"].includes(i.kind)||i.currency!=="USD"||o.source!=="SEC_EDGAR"||o.observationKind!=="FILING"||o.interval!==null||
   !e||e.version!=="equity-research-v1"||e.state!=="OBSERVED"||e.authorizesTrade!==false||
   e.instrumentId!==i.id||e.receiptId!==o.evidenceId||e.cutoffMs!==claim.cutoffMs)return {...blank,reason:"EVIDENCE_MISMATCH"};
  if(p.kind!=="FILING"||!["ANNUAL","QUARTER"].includes(p.frequency)||!date(p.start)||!date(p.end)||!filingDuration(p.start,p.end,p.frequency)||
    typeof p.accession!=="string"||!/^\d{10}-\d{2}-\d{6}$/.test(p.accession))return {...blank,reason:"PERIOD_MISMATCH"};
  const rows=p.frequency==="ANNUAL"?e.annual:e.quarters;
  if(!Array.isArray(rows)||rows.length>100)return {...blank,reason:"EVIDENCE_MISMATCH"};
  // A malformed inventory cannot establish uniqueness of the requested filing.
  for(const r of rows){
   if(!r||typeof r!=="object"||Array.isArray(r)||!date(r.start)||!date(r.end)||!filingDuration(r.start,r.end,p.frequency)||
    typeof r.accession!=="string"||!/^\d{10}-\d{2}-\d{6}$/.test(r.accession))return {...blank,reason:"EVIDENCE_MISMATCH"};
  }
  const matches=rows.filter(r=>r.start===p.start&&r.end===p.end&&r.accession===p.accession);
  const r=matches[0];
  if(matches.length!==1||!r||!date(r.filed)||r.filed<r.end||Date.parse(r.filed)+86400000>o.availableMs)
    return {...blank,reason:"PERIOD_MISMATCH"};
  if(!r.values||typeof r.values!=="object"||Array.isArray(r.values))return {...blank,reason:"MISSING_VALUE"};
  observed=metric==="SEC_REVENUE"?r.values.revenue:metric==="SEC_NET_INCOME"?r.values.netIncome:r.values.dilutedEps;
  if(!finite(observed))return {...blank,reason:"MISSING_VALUE"};
 }
 // Exact numeric comparisons; no user-controlled tolerance or rounding.
 const value=observed;
 const status=compareClaimValue(claim.operator,value,claim.value);
 if(status===null)return blank;
 return {...blank,status,reason:"EXACT_NUMERIC_COMPARISON",receiptId:o.evidenceId,
  observedValue:value,unit,absoluteTolerance:0};
}
