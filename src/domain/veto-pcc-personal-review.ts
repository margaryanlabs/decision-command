import {reviewProspectiveDecisionMemory} from "./veto-decision-memory-review.ts";
import {decodeReply,type Asset,type Reply} from "./veto-ai-dialogue.ts";
const assets=["BTCUSDT","ETHUSDT","SOLUSDT"] as const;
const record=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v);
export function parsePersonalReviewRequest(v:unknown){
 if(!record(v)||Object.keys(v).length!==3||v["consent"]!==true||!assets.some(s=>s===v["symbol"])||(v["locale"]!=="ru"&&v["locale"]!=="en"))return null;
 return {symbol:v["symbol"] as Asset,locale:v["locale"],consent:true as const};
}
/** Validate the entire bounded archive before selecting the asset; no private raw fields. */
export function personalMemoryProjection(rows:unknown,asset:Asset,asOf:number){
 const all=reviewProspectiveDecisionMemory(rows);
 if(all.state==="WITHHELD"||!Array.isArray(rows)||!Number.isSafeInteger(asOf)||asOf<=0)return null;
 for(const row of rows){
  if(!record(row)||Date.parse(String(row["recorded_at"]))>asOf||Date.parse(String(row["observed_close_at"]))>asOf||
   !Array.isArray(row["outcomes"])||row["outcomes"].some(o=>!record(o)||Date.parse(String(o["recorded_at"]))>asOf||Date.parse(String(o["evaluated_through"]))>asOf))return null;
 }
 const result=reviewProspectiveDecisionMemory(rows.filter(r=>r.symbol===asset.slice(0,-4)));
 if(result.state==="WITHHELD")return null;
 return {scope:"SELECTED_ASSET_WITHIN_LATEST_20" as const,asset,asOf,receipts:result.receiptCount,hypotheses:result.hypothesisCount,assessed:result.assessedCount,pending:result.pendingCount,censored:result.censoredCount,invalidated:result.invalidatedCount,state:result.state,fullHistory:false as const,tradingReturnsMeasured:false as const};
}
export type PersonalProjection=NonNullable<ReturnType<typeof personalMemoryProjection>>;
export function decodePersonalReview(value:unknown,asset:Asset):{memory:PersonalProjection;market:Reply}|null{
 if(!record(value)||value["version"]!=="pcc-personal-review-v1"||value["stored"]!==false||value["grants_execution_authority"]!==false)return null;
 const m=value["memory"],raw=value["market"];
 if(!record(m)||m["scope"]!=="SELECTED_ASSET_WITHIN_LATEST_20"||m["asset"]!==asset||m["fullHistory"]!==false||m["tradingReturnsMeasured"]!==false||!Number.isSafeInteger(m["asOf"])||Number(m["asOf"])<=0||Number(m["asOf"])>Date.now()+60000)return null;
 for(const k of ["receipts","hypotheses","assessed","pending","censored","invalidated"])if(!Number.isSafeInteger(m[k])||Number(m[k])<0||Number(m[k])>60)return null;
 const count=Number(m["receipts"]),hyp=Number(m["hypotheses"]),assessed=Number(m["assessed"]),pending=Number(m["pending"]),censored=Number(m["censored"]),invalidated=Number(m["invalidated"]);
 if(count>20||hyp<count||hyp>count*3||hyp!==assessed+pending+censored||invalidated>assessed||m["state"]!==(count===0?"EMPTY":assessed+censored>0?"DESCRIPTIVE":"PENDING"))return null;
 if(!record(raw)||raw["mode"]!=="RULE_BASED"||raw["llm_calls_attempted"]!==0)return null;
 const market=decodeReply(raw,asset);
 if(!market||market.evidence.length!==2||!market.evidence.some(e=>e.tool==="market")||!market.evidence.some(e=>e.tool==="challenge"))return null;
 return {memory:{scope:"SELECTED_ASSET_WITHIN_LATEST_20",asset,asOf:Number(m["asOf"]),receipts:count,hypotheses:hyp,assessed,pending,censored,invalidated,state:count===0?"EMPTY":assessed+censored>0?"DESCRIPTIVE":"PENDING",fullHistory:false,tradingReturnsMeasured:false},market};
}
