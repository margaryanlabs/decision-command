import type { ResearchInstrument } from "../../.pinned-source/src/domain/veto-global-instrument-registry";
import type { ResearchInterval } from "../../.pinned-source/src/domain/veto-multi-asset-research";

/** Public research projection only. Not an auth decision, source licence or trade permission.
 *  The instrument, source policy and receipt must originate from existing server-side adapters.
 *  Never accept these arguments as an untrusted client request.
 */
export type ContextReceipt = {
 instrumentId:string; source:string; evidenceId:string;
 observedMs:number; availableMs:number; interval:ResearchInterval|null;
 observationKind:"CLOSED_BAR"|"REFERENCE"|"FILING"|"OFFICIAL_RELEASE";
};
export type SourceAdmission = {
 source:string; allowed:boolean; maxAgeMs:number;
};
export type FinancialContextV1 = {
 version:"financial-context-v1";
 instrument:Pick<ResearchInstrument,"id"|"symbol"|"kind"|"venue"|"currency"|"baseCurrency"|"timezone"|"mic">;
 cutoffMs:number;
 dataState:"OBSERVED"|"STALE"|"UNAVAILABLE";
 reason:"NONE"|"MISSING_RECEIPT"|"SOURCE_NOT_ADMITTED"|"IDENTITY_MISMATCH"|"INVALID_RECEIPT"|"AFTER_CUTOFF"|"EXPIRED";
 observation:ContextReceipt|null;
 authorizesTrade:false;
};
const stamp=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<=4102444800000;
const validSource=(s:string)=>typeof s==="string"&&/^[A-Za-z0-9_.:-]{1,100}$/.test(s);
const intervals=["1h","4h","1day"];
const kinds=["CLOSED_BAR","REFERENCE","FILING","OFFICIAL_RELEASE"];

export function projectFinancialContext(instrument:ResearchInstrument,cutoffMs:number,receipt:ContextReceipt|null,policy:SourceAdmission|null):FinancialContextV1 {
 if(!stamp(cutoffMs)||!instrument.id||!instrument.symbol)throw Error("INVALID_FINANCIAL_CONTEXT");
 const context:FinancialContextV1={version:"financial-context-v1",instrument:{
  id:instrument.id,symbol:instrument.symbol,kind:instrument.kind,venue:instrument.venue,
  currency:instrument.currency,baseCurrency:instrument.baseCurrency,timezone:instrument.timezone,mic:instrument.mic
 },cutoffMs,dataState:"UNAVAILABLE",reason:"MISSING_RECEIPT",observation:null,authorizesTrade:false};
 if(!receipt)return context;
 if(receipt.instrumentId!==instrument.id)return {...context,reason:"IDENTITY_MISMATCH"};
 if(!policy||policy.allowed!==true||!validSource(policy.source)||policy.source!==receipt.source||
    !Number.isSafeInteger(policy.maxAgeMs)||policy.maxAgeMs<=0)return {...context,reason:"SOURCE_NOT_ADMITTED"};
 if(typeof receipt.evidenceId!=="string"||!/^[a-f0-9]{64}$/.test(receipt.evidenceId)||!stamp(receipt.observedMs)||!stamp(receipt.availableMs)||
    receipt.availableMs<receipt.observedMs||!kinds.includes(receipt.observationKind)||
    (receipt.interval!==null&&!intervals.includes(receipt.interval))||
    (receipt.observationKind==="CLOSED_BAR"&&receipt.interval===null))return {...context,reason:"INVALID_RECEIPT"};
 if(receipt.availableMs>cutoffMs)return {...context,reason:"AFTER_CUTOFF"};
 const observation:ContextReceipt={instrumentId:receipt.instrumentId,source:receipt.source,evidenceId:receipt.evidenceId,
  observedMs:receipt.observedMs,availableMs:receipt.availableMs,interval:receipt.interval,observationKind:receipt.observationKind};
 const stale=cutoffMs-receipt.observedMs>policy.maxAgeMs;
 return {...context,dataState:stale?"STALE":"OBSERVED",reason:stale?"EXPIRED":"NONE",observation};
}
