// Project only current SEC capture metadata and selected actuals from the existing adapter.
// No consensus, valuation, live price, external model, or historical replay.
import type {secV3CurrentContext} from "../lib/veto-invest-filings.server";
import {validNvidiaEndMarketEvidence} from "./veto-nvidia-end-market.ts";
import {validNvidiaMarginEvidence} from "./veto-nvidia-margin-reconciliation.ts";
type Capture=NonNullable<Awaited<ReturnType<typeof secV3CurrentContext>>>;
type Task="COMPANY_FUNDAMENTALS"|"EARNINGS";
const finite=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?v:null;
const date=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export function projectFinancialSec(task:Task,symbol:string,instrumentId:string,capture:Capture|null,now:number){
 if(!capture||capture.version!=="invest-current-context-v1"||capture.authorizesTrade!==false||capture.archiveState!=="NOT_PERSISTED"||capture.clockBasis!=="CAPTURE_COMPLETION")return null;
 const c=capture.context,e=capture.equity,o=c.observation;
 if(c.version!=="financial-context-v1"||c.authorizesTrade!==false||c.dataState!=="OBSERVED"||c.instrument.id!==instrumentId||c.instrument.symbol!==symbol||c.instrument.kind!=="equity"||c.instrument.currency!=="USD"||!o||o.source!=="SEC_EDGAR"||o.observationKind!=="FILING"||o.instrumentId!==instrumentId||!(/^[a-f0-9]{64}$/).test(o.evidenceId)||!Number.isSafeInteger(c.cutoffMs)||c.cutoffMs<1e12||o.availableMs!==c.cutoffMs||o.observedMs!==c.cutoffMs||!Number.isSafeInteger(now)||now<c.cutoffMs||now-c.cutoffMs>3600000)return null;
 if(e.version!=="equity-research-v1"||e.state!=="OBSERVED"||e.authorizesTrade!==false||e.instrumentId!==instrumentId||e.cutoffMs!==c.cutoffMs||e.receiptId!==o.evidenceId)return null;
 const base={version:"financial-sec-research-v1",task,symbol,instrumentId,source:"SEC_EDGAR",currency:"USD",captureMs:c.cutoffMs,receiptId:o.evidenceId,archiveState:"NOT_PERSISTED",authorizesTrade:false,consensusAvailable:false};
 const filing=(r:{start:string;end:string;filed:string;accession:string})=>date(r.start)&&date(r.end)&&date(r.filed)&&r.start<=r.end&&r.end<=r.filed&&r.filed<new Date(c.cutoffMs).toISOString().slice(0,10)&&/^\d{10}-\d{2}-\d{6}$/.test(r.accession);
 if(task==="COMPANY_FUNDAMENTALS"){
  if(!Array.isArray(e.annual)||!e.annual.length||e.annual.length>12||!e.annual.every(filing))return null;
  const r=[...e.annual].sort((a,b)=>b.end.localeCompare(a.end))[0]!;
  if(finite(r.values.revenue)===null||r.values.revenue!<=0)return null;
  return {...base,period:"ANNUAL",start:r.start,end:r.end,filed:r.filed,accession:r.accession,actuals:{revenueUsd:r.values.revenue,netIncomeUsd:finite(r.values.netIncome),freeCashFlowUsd:finite(r.freeCashFlow)}};
 }
 if(task!=="EARNINGS")return null;
 const q=capture.earnings;
 if(q.version!=="earnings-research-v1"||q.state!=="OBSERVED"||q.authorizesTrade!==false||q.instrumentId!==instrumentId||q.cutoffMs!==c.cutoffMs||q.receiptId!==o.evidenceId||q.consensus.state!=="UNAVAILABLE"||!Array.isArray(q.quarters)||!q.quarters.length||q.quarters.length>12||!q.quarters.every(filing))return null;
 const r=[...q.quarters].sort((a,b)=>b.end.localeCompare(a.end))[0]!;
 if(finite(r.revenueUsd)===null||r.revenueUsd<=0)return null;
 const detail=capture.nvidiaEndMarkets;
 const endMarkets=symbol==="NVDA"&&validNvidiaEndMarketEvidence(detail,r,now)?{nvidiaEndMarkets:detail}:{};
 const margin=capture.nvidiaMargin;
 const reconciliation=symbol==="NVDA"&&validNvidiaMarginEvidence(margin,r,now)?{nvidiaMargin:margin}:{};
 return {...base,period:"QUARTER",start:r.start,end:r.end,filed:r.filed,accession:r.accession,
  actuals:{revenueUsd:r.revenueUsd,netIncomeUsd:finite(r.netIncomeUsd),dilutedEpsUsd:finite(r.dilutedEpsUsd),
   revenueYoy:finite(r.revenueYoy),grossProfitUsd:finite(r.grossProfitUsd),grossMarginGaap:finite(r.grossMarginGaap)},
  ...endMarkets,...reconciliation};
}
