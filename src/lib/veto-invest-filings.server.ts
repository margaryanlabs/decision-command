import "@tanstack/react-start/server-only";
import { financialResearch, SEC_COMPANIES } from "../domain/veto-invest-filings";
import { readSecText, secUserAgent } from "./veto-charts-sec-source.server";
import {findSecIssuer, validSecTicker} from "../domain/veto-sec-issuer-directory";
import {loadSecIssuers} from "./veto-sec-issuer-directory.server";
import {createHash} from "node:crypto";
import {v3RightsAdmission} from "../domain/veto-ai-v3-data-rights";
import {ASSETS} from "../domain/asset-catalog";
import {researchInstrument} from "../domain/veto-global-instrument-registry";
import {projectFinancialContext} from "../domain/veto-financial-context";
import {researchEquity} from "../domain/veto-equity-research";
import {researchEarnings} from "../domain/veto-earnings-research";
import type {NvidiaEndMarketEvidence} from "../domain/veto-nvidia-end-market";
import type {NvidiaMarginEvidence} from "../domain/veto-nvidia-margin-reconciliation";

function currentCapture(symbol:string,cik:number,content:string,payload:unknown,capturedMs:number){
  const seed=SEC_COMPANIES.find(c=>c.symbol===symbol&&c.cik===cik),asset=ASSETS[symbol];
  const instrument=seed&&asset?researchInstrument(asset):null;
  if(!instrument||instrument.kind!=="equity"||instrument.currency!=="USD")return null;
  const rawSha256=createHash("sha256").update(content,"utf8").digest("hex");
  // Hash binds the captured body and scope, not an SEC signature or proof of
  // when a historic filing was first public. No archive is written here.
  const evidenceId=createHash("sha256").update(JSON.stringify(["sec-current-capture-v1",instrument.id,cik,capturedMs,rawSha256])).digest("hex");
  const context=projectFinancialContext(instrument,capturedMs,{instrumentId:instrument.id,source:"SEC_EDGAR",evidenceId,
    observedMs:capturedMs,availableMs:capturedMs,interval:null,observationKind:"FILING"},
    {source:"SEC_EDGAR",allowed:true,maxAgeMs:TTL_MS});
  const equity=researchEquity(context,{instrumentId:instrument.id,symbol,cik,payload,receiptId:evidenceId,availableMs:capturedMs});
  return {version:"invest-current-context-v1" as const,archiveState:"NOT_PERSISTED" as const,clockBasis:"CAPTURE_COMPLETION" as const,
    rawSha256,context,equity,earnings:researchEarnings(context,equity),valuation:"EXPLICIT_ASSUMPTIONS_REQUIRED" as const,authorizesTrade:false as const};
}
type Capture=ReturnType<typeof currentCapture>;

const MAX_BYTES = 12_000_000;
const TTL_MS = 3_600_000;
const MAX_CACHED_ISSUERS = 64;
const MAX_PENDING_READS = 3;
let pendingReads = 0;
type CachedResearch = { expires: number; pending: boolean; data: Promise<{research:ReturnType<typeof financialResearch>;capture:Capture;captureReviewId:string|null}> };
const requestCache = new Map<number, CachedResearch>();

async function loadResearch(symbol: string) {
  if (!validSecTicker(symbol)) return { ok: false as const, code: "INVEST_ISSUER_UNSUPPORTED" };
  const userAgent = secUserAgent();
  if (!userAgent) {
    return { ok: false as const, code: "SEC_ACCESS_NOT_CONFIGURED" };
  }
  // Preserve existing verified seed issuers even during directory outages.
  // All other tickers resolve against SEC's current ticker/CIK map.
  let issuer: import("../domain/veto-sec-issuer-directory").SecIssuer | undefined = SEC_COMPANIES.find(company => company.symbol === symbol);
  if (!issuer) {
    try {
      const discovered = findSecIssuer(await loadSecIssuers(), symbol);
      if (!discovered) return {ok:false as const,code:"INVEST_ISSUER_UNSUPPORTED"};
      issuer = discovered;
    } catch {
      return {ok:false as const,code:"SEC_DIRECTORY_UNAVAILABLE"};
    }
  }
  const sourceUrl = `https://data.sec.gov/api/xbrl/companyfacts/CIK${String(issuer.cik).padStart(10, "0")}.json`;
  const now = Date.now();
  const cik = issuer.cik;
  let current = requestCache.get(cik);
  if (!current || (!current.pending && current.expires <= now)) {
    if (pendingReads >= MAX_PENDING_READS) return {ok: false as const, code: "SEC_SOURCE_BUSY"};
    requestCache.delete(cik);
    if (requestCache.size >= MAX_CACHED_ISSUERS) {
      const oldest = [...requestCache].find(([, entry]) => !entry.pending);
      if (!oldest) return {ok: false as const, code: "SEC_SOURCE_BUSY"};
      requestCache.delete(oldest[0]);
    }
    pendingReads++;
    const data: CachedResearch["data"] = readSecText(sourceUrl, userAgent, "application/json", MAX_BYTES).then(content => {
      if (content === null) throw new Error("SEC_SOURCE_UNAVAILABLE");
      const asOf = new Date(now).toISOString().slice(0, 10);
      const payload:unknown=JSON.parse(content);
      const capturedMs=Date.now();
      const research = financialResearch(payload, cik, asOf);
      if (!research.statements.length && !research.quarters.length) throw new Error("SEC_FINANCIAL_STATEMENTS_UNAVAILABLE");
      let capture:Capture=null;
      const rights=v3RightsAdmission("SEC_NUMERIC_FACTS",process.env,capturedMs);
      if(rights.allowed){
        // V3 is optional: its projection must never break the existing Invest product.
        try{capture=currentCapture(symbol,cik,content,payload,capturedMs);}catch{capture=null;}
      }
      return {research,capture,captureReviewId:capture?rights.reviewId:null};
    }).finally(() => {
      pendingReads--;
      const entry = requestCache.get(cik);
      if (entry?.data === data) entry.pending = false;
    });
    current = { expires: now + TTL_MS, pending: true, data };
  }
  requestCache.delete(cik);
  requestCache.set(cik, current);
  try {
    return { ok: true as const, issuer, sourceUrl, ...await current.data };
  } catch {
    // Keep a short failure cooldown to protect SEC's fair-access limits.
    current.expires = Math.min(current.expires, now + 30_000);
    return { ok: false as const, code: "SEC_SOURCE_UNAVAILABLE" };
  }
}

/** Preserve the existing public filings response; internal capture never leaks. */
export async function secAnnualResearch(symbol:string){
 const result=await loadResearch(symbol);
 if(!result.ok)return result;
 return {ok:true as const,issuer:result.issuer,sourceUrl:result.sourceUrl,...result.research};
}

/** Operator gateway only; current capture, not a historical replay. */
export async function secV3CurrentContext(
 symbol:string, includeNvidiaFilingEvidence=false,
):Promise<(NonNullable<Capture>&{nvidiaEndMarkets?:NvidiaEndMarketEvidence;nvidiaMargin?:NvidiaMarginEvidence})|null>{
 const rights=v3RightsAdmission("SEC_NUMERIC_FACTS",process.env,Date.now());
 if(!rights.allowed||
   !SEC_COMPANIES.some(c=>c.symbol===symbol))return null;
 const result=await loadResearch(symbol);
 const current=v3RightsAdmission("SEC_NUMERIC_FACTS",process.env,Date.now());
 if(!current.allowed||current.reviewId!==rights.reviewId||!result.ok||result.captureReviewId!==current.reviewId||!result.capture||result.capture.equity.state!=="OBSERVED"||result.capture.context.instrument.symbol!==symbol||
  Date.now()-result.capture.context.cutoffMs<0||Date.now()-result.capture.context.cutoffMs>TTL_MS)return null;
 const capture=result.capture;
 const quarter=capture.earnings.quarters[0];
 const userAgent=includeNvidiaFilingEvidence&&symbol==="NVDA"&&quarter?secUserAgent():null;
 if(!userAgent||!quarter||!rights.reviewId)return capture;
 const stillAllowed=()=>{
  const latest=v3RightsAdmission("SEC_NUMERIC_FACTS",process.env,Date.now());
  return latest.allowed&&latest.reviewId===rights.reviewId;
 };
 const reviewId=rights.reviewId;
 const detail=await import("./veto-nvidia-end-market.server")
  .then(({readNvidiaFilingEvidence})=>readNvidiaFilingEvidence(quarter,userAgent,reviewId,stillAllowed))
  .catch(()=>null);
 if(!stillAllowed()||Date.now()-capture.context.cutoffMs<0||Date.now()-capture.context.cutoffMs>TTL_MS)return null;
 return {...capture,...(detail?.endMarkets?{nvidiaEndMarkets:detail.endMarkets}:{}),
  ...(detail?.margin?{nvidiaMargin:detail.margin}:{})};
}
