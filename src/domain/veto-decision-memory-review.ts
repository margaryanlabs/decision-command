/**
 * VETO V120 — Prospective Decision Memory review.
 *
 * Read-only bounded projection over authenticated, server-verified receipts.
 * It is NOT a signal, prediction accuracy, strategy win rate or evidence of
 * returns. The upstream API exposes only the owner's latest 20 records.
 */
export const VETO_MEMORY_REVIEW_VERSION="veto-decision-memory-review/1.0" as const;
export const VETO_MEMORY_REVIEW_SCOPE="LATEST_20_OWNER_RECEIPTS" as const;
type Direction="bullish"|"bearish"|"neutral";
type Outcome="CENSORED"|"TRIGGERED"|"TRIGGERED_THEN_INVALIDATED"|
 "INVALIDATED_BEFORE_TRIGGER"|"NOT_TRIGGERED"|"RANGE_HELD"|"RANGE_BROKEN";
export type MemoryReviewResult={
 version:typeof VETO_MEMORY_REVIEW_VERSION;
 scope:typeof VETO_MEMORY_REVIEW_SCOPE;
 state:"EMPTY"|"PENDING"|"DESCRIPTIVE"|"WITHHELD";
 reason:"NO_RECORDS"|"AWAITING_ASSESSMENT"|"SERVER_RECEIPTS_ONLY"|"INVALID_ARCHIVE"|"PARTIAL_OUTCOME_SET";
 receiptCount:number;
 hypothesisCount:number;
 assessedCount:number;
 pendingCount:number;
 censoredCount:number;
 conditionalTriggerCount:number;
 invalidatedCount:number;
 notTriggeredCount:number;
 rangeHeldCount:number;
 rangeBrokenCount:number;
 byDirection:Record<Direction,{total:number;assessed:number;pending:number}>;
 independentProof:false;
 calibratedAccuracy:false;
 tradingReturnsMeasured:false;
 fullHistory:false;
 eligibleForLive:false;
};
const step:Record<string,number>={"5m":300_000,"15m":900_000,"1h":3_600_000,
 "4h":14_400_000,"1d":86_400_000};
const directions:readonly Direction[]=["bullish","bearish","neutral"];
const outcomeTypes:readonly Outcome[]=["CENSORED","TRIGGERED",
 "TRIGGERED_THEN_INVALIDATED","INVALIDATED_BEFORE_TRIGGER","NOT_TRIGGERED",
 "RANGE_HELD","RANGE_BROKEN"];
const isRecord=(value:unknown):value is Record<string,unknown>=>
 !!value&&typeof value==="object"&&!Array.isArray(value);
const isDirection=(v:unknown):v is Direction=>directions.some(x=>x===v);
const isOutcome=(v:unknown):v is Outcome=>outcomeTypes.some(x=>x===v);
const iso=(value:unknown):number|null=>{
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value))return null;
 const t=Date.parse(value);
 return Number.isFinite(t)&&t>0?t:null;
};
const emptyGroups=():MemoryReviewResult["byDirection"]=>({
 bullish:{total:0,assessed:0,pending:0},
 bearish:{total:0,assessed:0,pending:0},
 neutral:{total:0,assessed:0,pending:0},
});
const base=():MemoryReviewResult=>({
 version:VETO_MEMORY_REVIEW_VERSION,scope:VETO_MEMORY_REVIEW_SCOPE,
 state:"WITHHELD",reason:"INVALID_ARCHIVE",receiptCount:0,hypothesisCount:0,
 assessedCount:0,pendingCount:0,censoredCount:0,conditionalTriggerCount:0,
 invalidatedCount:0,notTriggeredCount:0,rangeHeldCount:0,rangeBrokenCount:0,
 byDirection:emptyGroups(),independentProof:false,calibratedAccuracy:false,
 tradingReturnsMeasured:false,fullHistory:false,eligibleForLive:false,
});
function invalid(reason:MemoryReviewResult["reason"]):MemoryReviewResult{
 return {...base(),state:"WITHHELD",reason};
}
/** Fail closed if any record, relationship, direction, time or outcome is broken.
 * CENSORED is never classified as a positive or negative resolved hypothesis.
 * No outcome can be counted if only part of a receipt was assessed.
 */
export function reviewProspectiveDecisionMemory(input:unknown):MemoryReviewResult{
 if(!Array.isArray(input)||input.length>20)return invalid("INVALID_ARCHIVE");
 if(!input.length)return {...base(),state:"EMPTY",reason:"NO_RECORDS"};
 let review=base();const unique=new Set<string>();
 for(const value of input){
  if(!isRecord(value))return invalid("INVALID_ARCHIVE");
  const id=value["receipt_id"],symbol=value["symbol"],interval=value["timeframe"];
  const recorded=iso(value["recorded_at"]),closed=iso(value["observed_close_at"]);
  if(typeof id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)||
    unique.has(id.toLowerCase())||typeof symbol!=="string"||!["BTC","ETH","SOL"].includes(symbol)||
    typeof interval!=="string"||!Object.hasOwn(step,interval)||
    recorded===null||closed===null||recorded<=closed||
    typeof value["receipt_sha256"]!=="string"||!/^[a-f0-9]{64}$/.test(value["receipt_sha256"])||
    typeof value["observed_price"]!=="number"||!Number.isFinite(value["observed_price"])||
    value["observed_price"]<=0||!Array.isArray(value["hypotheses"])||
    value["hypotheses"].length===0||value["hypotheses"].length>3||
    !Array.isArray(value["outcomes"])||value["outcomes"].length>3)
    return invalid("INVALID_ARCHIVE");
  unique.add(id.toLowerCase());
  const hypotheses=new Set<Direction>();
  for(const hyp of value["hypotheses"]){
   if(!isRecord(hyp)||!isDirection(hyp["direction"])||hypotheses.has(hyp["direction"]))
    return invalid("INVALID_ARCHIVE");
   hypotheses.add(hyp["direction"]);
  }
  const resolved=new Map<Direction,Outcome>();
  for(const outcome of value["outcomes"]){
   if(!isRecord(outcome)||outcome["receipt_id"]!==id||
      !isDirection(outcome["direction"])||!hypotheses.has(outcome["direction"])||
      resolved.has(outcome["direction"])||!isOutcome(outcome["result"]))
    return invalid("INVALID_ARCHIVE");
   const assessedAt=iso(outcome["evaluated_through"]);
   const savedAt=iso(outcome["recorded_at"]);
   const horizon=closed+12*step[interval]!;
   if(assessedAt===null||savedAt===null||assessedAt<horizon||
      savedAt<assessedAt||savedAt<recorded)
    return invalid("INVALID_ARCHIVE");
   // Neutral ranges can only have range outcomes. Directional triggers
   // must never be misrepresented by neutral conditional observations.
   const isRange=outcome["result"]==="RANGE_HELD"||outcome["result"]==="RANGE_BROKEN";
   if((outcome["direction"]==="neutral")!==isRange && outcome["result"]!=="CENSORED")
    return invalid("INVALID_ARCHIVE");
   resolved.set(outcome["direction"],outcome["result"]);
  }
  // Existing server writes outcomes atomically by complete receipt;
  // partial result sets indicate an integrity incident, not success.
  if(resolved.size>0&&resolved.size!==hypotheses.size)
   return invalid("PARTIAL_OUTCOME_SET");
  review.receiptCount++;
  review.hypothesisCount+=hypotheses.size;
  for(const direction of hypotheses){
   review.byDirection[direction].total++;
   const outcome=resolved.get(direction);
   if(!outcome){review.pendingCount++;review.byDirection[direction].pending++;continue;}
   if(outcome==="CENSORED"){review.censoredCount++;continue;}
   review.assessedCount++;review.byDirection[direction].assessed++;
   if(outcome==="TRIGGERED"||outcome==="TRIGGERED_THEN_INVALIDATED")review.conditionalTriggerCount++;
   if(outcome==="TRIGGERED_THEN_INVALIDATED"||outcome==="INVALIDATED_BEFORE_TRIGGER")
     review.invalidatedCount++;
   if(outcome==="NOT_TRIGGERED")review.notTriggeredCount++;
   if(outcome==="RANGE_HELD")review.rangeHeldCount++;
   if(outcome==="RANGE_BROKEN")review.rangeBrokenCount++;
  }
 }
 return {...review,state:review.assessedCount>0||review.censoredCount>0?"DESCRIPTIVE":"PENDING",
  reason:review.assessedCount>0||review.censoredCount>0?"SERVER_RECEIPTS_ONLY":"AWAITING_ASSESSMENT"};
}
