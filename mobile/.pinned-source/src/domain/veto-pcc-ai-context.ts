import {reviewProspectiveDecisionMemory} from "./veto-decision-memory-review.ts";

/** Internal context contract. Consent is explicit for this request only; it
 * does not authenticate the caller, grant dialogue access, or authorize storage.
 * The caller must obtain the archive from the verified owner's repository. */
export type PccAiContextRequest = {scope:"DECISION_MEMORY";consent:"READ_ONCE";symbol:"BTC"|"ETH"|"SOL"};
const isObject=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
export function parsePccAiContextRequest(input:unknown):PccAiContextRequest|null {
 if(!isObject(input)||Object.keys(input).length!==3||
    !Object.hasOwn(input,"scope")||!Object.hasOwn(input,"consent")||!Object.hasOwn(input,"symbol")||
    input["scope"]!=="DECISION_MEMORY"||input["consent"]!=="READ_ONCE"||
    (input["symbol"]!=="BTC"&&input["symbol"]!=="ETH"&&input["symbol"]!=="SOL"))return null;
 return {scope:"DECISION_MEMORY",consent:"READ_ONCE",symbol:input["symbol"]};
}

/** Reuse the existing receipt integrity/review rules. Only a narrow, current
 * descriptive projection crosses this internal boundary. No raw bars, prices,
 * free text, credentials, owner IDs or arbitrary receipt selection. */
export function projectPccAiDecisionContext(input:PccAiContextRequest,archive:unknown,asOfMs:number){
 if(!parsePccAiContextRequest(input)||!Number.isSafeInteger(asOfMs)||asOfMs<=0||
    asOfMs>8_640_000_000_000_000||!Array.isArray(archive)||
    reviewProspectiveDecisionMemory(archive).state==="WITHHELD")return null;
 const before=(v:unknown)=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&Date.parse(v)<=asOfMs;
 // Validate the entire bounded archive before filtering; never hide corruption
 // or accidentally pass a future outcome into the current observation.
 for(const row of archive){
  if(!isObject(row)||(row["symbol"]!=="BTC"&&row["symbol"]!=="ETH"&&row["symbol"]!=="SOL")||
     !before(row["recorded_at"])||!before(row["observed_close_at"])||!Array.isArray(row["outcomes"])||
     row["outcomes"].some(o=>!isObject(o)||!before(o["recorded_at"])||!before(o["evaluated_through"])))return null;
 }
 const selected=(archive as Record<string,unknown>[]).filter(row=>row["symbol"]===input["symbol"]);
 const review=reviewProspectiveDecisionMemory(selected);
 if(review.state==="WITHHELD")return null;
 return {
  version:"veto-pcc-ai-context/1.0" as const,
  scope:"SELECTED_ASSET_WITHIN_LATEST_20_OWNER_RECEIPTS" as const,
  symbol:input["symbol"],asOf:new Date(asOfMs).toISOString(),
  evidence:selected.map(row=>({receiptId:row["receipt_id"] as string,recordedAt:row["recorded_at"] as string,
    observedCloseAt:row["observed_close_at"] as string,interval:row["timeframe"] as string,
    receiptSha256:row["receipt_sha256"] as string})),
  review,
  limitations:{fullHistory:false,marketForecast:false,investmentRecommendation:false,
    executionAuthority:false,externalDisclosureAllowed:false,conversationPersistenceAllowed:false} as const,
 };
}
