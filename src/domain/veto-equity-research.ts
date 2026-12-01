import {financialResearch, financialStatementRatios, extendedFinancialRatios} from "./veto-invest-filings.ts";
import type {FinancialContextV1} from "./veto-financial-context";
import type {AnnualStatement} from "./veto-invest-filings";

/** An adapter for trusted SEC issuer mapping and archived companyfacts.
 * A filing date is day-level, not a publication timestamp. Exclude the
 * cutoff's UTC date conservatively. A current payload cannot prove historical
 * availability: the server must supply a verified archive receipt.
 * No network access, no user-controlled issuer mapping, no trade authority.
 */
type IssuerEvidence = {instrumentId:string;symbol:string;cik:number;payload:unknown;receiptId:string;availableMs:number};
type Metrics = ReturnType<typeof financialStatementRatios> & ReturnType<typeof extendedFinancialRatios>;
export type EquityReport = {start:string;end:string;filed:string;accession:string;filingUrl:string;values:AnnualStatement["values"];freeCashFlow:number|null;comparableRevenue:AnnualStatement["comparableRevenue"];ratios:Metrics};
type Reason = "NONE"|"INVALID_SCOPE"|"MISSING_EVIDENCE"|"IDENTITY_MISMATCH"|"UNVERIFIED_RECEIPT"|"AFTER_CUTOFF"|"INVALID_FILINGS"|"NO_ANNUAL_REPORT";
export type EquityResearch = {version:"equity-research-v1";instrumentId:string|null;cutoffMs:number|null;state:"OBSERVED"|"UNAVAILABLE";reason:Reason;receiptId:string|null;cik:number|null;annual:EquityReport[];quarters:EquityReport[];authorizesTrade:false};

export function researchEquity(context:FinancialContextV1,evidence:IssuerEvidence|null):EquityResearch {
 const valid=context?.version==="financial-context-v1"&&context.authorizesTrade===false&&
  typeof context.instrument?.id==="string"&&context.instrument.id.length>0&&
  (context.instrument.kind==="equity"||context.instrument.kind==="depositary_receipt")&&
  Number.isSafeInteger(context.cutoffMs)&&context.cutoffMs>=86400000&&context.cutoffMs<=4102444800000;
 const base:EquityResearch={version:"equity-research-v1",instrumentId:valid?context.instrument.id:null,
  cutoffMs:valid?context.cutoffMs:null,state:"UNAVAILABLE",reason:"INVALID_SCOPE",receiptId:null,cik:null,annual:[],quarters:[],authorizesTrade:false};
 if(!valid)return base;
 if(!evidence)return {...base,reason:"MISSING_EVIDENCE"};
 if(evidence.instrumentId!==context.instrument.id||evidence.symbol!==context.instrument.symbol||
    !Number.isSafeInteger(evidence.cik)||evidence.cik<=0||evidence.cik>9999999999)return {...base,reason:"IDENTITY_MISMATCH"};
 if(typeof evidence.receiptId!=="string"||!/^[a-f0-9]{64}$/.test(evidence.receiptId)||
    context.dataState!=="OBSERVED"||context.observation?.observationKind!=="FILING"||
    context.observation.source!=="SEC_EDGAR"||context.observation.evidenceId!==evidence.receiptId||
    context.observation.instrumentId!==evidence.instrumentId||context.observation.availableMs!==evidence.availableMs||
    !Number.isSafeInteger(evidence.availableMs)||evidence.availableMs<0)return {...base,reason:"UNVERIFIED_RECEIPT"};
 if(evidence.availableMs>context.cutoffMs)return {...base,reason:"AFTER_CUTOFF"};
 // Exclude publication-day ambiguity and never admit filings after capture.
 const boundary=new Date(Math.min(evidence.availableMs,context.cutoffMs));
 const previousDay=new Date(Date.UTC(boundary.getUTCFullYear(),boundary.getUTCMonth(),boundary.getUTCDate())-86400000).toISOString().slice(0,10);
 try{
  const data=financialResearch(evidence.payload,evidence.cik,previousDay);
  const project=(statements:AnnualStatement[])=>statements.filter(s=>s.values.revenue!==null&&Number.isFinite(s.values.revenue)&&s.values.revenue>0).map(s=>({
   start:s.start,end:s.end,filed:s.filed,accession:s.accession,filingUrl:s.filingUrl,
   values:s.values,freeCashFlow:s.freeCashFlow!==null&&Number.isFinite(s.freeCashFlow)?s.freeCashFlow:null,
   comparableRevenue:s.comparableRevenue??null,
   ratios:{...financialStatementRatios(s),...extendedFinancialRatios(s)}
  }));
  const annual=project(data.statements),quarters=project(data.quarters);
  if(!annual.length&&!quarters.length)return {...base,reason:"NO_ANNUAL_REPORT"};
  return {...base,state:"OBSERVED",reason:"NONE",receiptId:evidence.receiptId,cik:evidence.cik,annual,quarters};
 }catch{return {...base,reason:"INVALID_FILINGS"};}
}
