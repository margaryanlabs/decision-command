import {reviewProspectiveDecisionMemory} from "./veto-decision-memory-review.ts";

/** Library projection of the existing authenticated latest-20 receipt list.
 * Validation is not authentication. Callers must independently verify owner.
 * Never aggregates Paper, Live, local snapshots or AI dialogue contents.
 */
export const LIBRARY_FILTERS=["ALL","PENDING","ASSESSED","CENSORED"] as const;
export type LibraryFilter=typeof LIBRARY_FILTERS[number];
type ReceiptIndex={
 receipt_id:string;symbol:string;timeframe:string;recorded_at:string;
 observed_close_at:string;observed_price:number;receipt_sha256:string;
 hypotheses:{direction:string}[];
 outcomes:{direction:string;result:string;evaluated_through:string;recorded_at:string}[];
};
export function selectLibraryReceipts<T extends ReceiptIndex>(records:readonly T[],query:string,filter:LibraryFilter):T[]|null{
 if(!LIBRARY_FILTERS.includes(filter)||typeof query!=="string"||query.length>160||
    reviewProspectiveDecisionMemory(records).state==="WITHHELD")return null;
 if(records.some(r=>typeof r.symbol!=="string"||!["BTC","ETH","SOL"].includes(r.symbol)))return null;
 const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 return records.filter(r=>{
  const pending=r.outcomes.length===0;
  const censored=r.outcomes.some(o=>o.result==="CENSORED");
  const assessed=r.outcomes.some(o=>o.result!=="CENSORED");
  if(filter==="PENDING"&&!pending||filter==="ASSESSED"&&!assessed||filter==="CENSORED"&&!censored)return false;
  const hay=[r.receipt_id,r.symbol,r.timeframe,r.recorded_at,r.receipt_sha256,
    ...r.hypotheses.map(h=>h.direction),...r.outcomes.map(o=>o.result)].join(" ").toLowerCase();
  return terms.every(term=>hay.includes(term));
 }).sort((a,b)=>Date.parse(b.recorded_at)-Date.parse(a.recorded_at)||a.receipt_id.localeCompare(b.receipt_id));
}
/** Export only allowlisted index fields. Not full Evidence Passport, not
 * independently attested proof, never a backup of the entire account.
 */
export function libraryReceiptExport<T extends ReceiptIndex>(records:readonly T[],query:string,filter:LibraryFilter,exportedAt:number):string|null{
 const selected=selectLibraryReceipts(records,query,filter);
 if(!selected||!Number.isSafeInteger(exportedAt)||exportedAt<=0||exportedAt>4102444800000)return null;
 return JSON.stringify({
  schema:"VETO_LIBRARY_RECEIPT_INDEX_V1",scope:"FILTERED_LATEST_20_OWNER_RECEIPTS",
  exportedAt:new Date(exportedAt).toISOString(),filter,fullHistory:false,independentProof:false,tradingReturnsMeasured:false,
  records:selected.map(r=>({receipt_id:r.receipt_id,symbol:r.symbol,timeframe:r.timeframe,
    recorded_at:r.recorded_at,observed_close_at:r.observed_close_at,observed_price:r.observed_price,
    receipt_sha256:r.receipt_sha256,hypotheses:r.hypotheses.map(h=>({direction:h.direction})),
    outcomes:r.outcomes.map(o=>({direction:o.direction,result:o.result,evaluated_through:o.evaluated_through,recorded_at:o.recorded_at}))}))
 },null,2);
}
