import {reviewProspectiveDecisionMemory} from "./veto-decision-memory-review.ts";

type Direction="bullish"|"bearish"|"neutral";
type Group={symbol:string;interval:string;direction:Direction;receipts:number;assessed:number;pending:number;censored:number;invalidatedFirst:number;triggerThenInvalidated:number;noTrigger:number;triggerObserved:number;rangeHeld:number;rangeBroken:number};
/** Descriptive outcomes, not actual trader actions or statistically independent trials.
 * Group only identical asset, interval and direction. Never score a person. */
export function summarizeDecisionPatterns(input:unknown,asOf:number){
 const review=reviewProspectiveDecisionMemory(input);
 if(review.state==="WITHHELD"||!Array.isArray(input)||!Number.isSafeInteger(asOf)||asOf<=0)return null;
 const groups=new Map<string,Group>();
 for(const row of input){
  if(Date.parse(row.recorded_at)>asOf||Date.parse(row.observed_close_at)>asOf||
     row.outcomes.some((o:{recorded_at:string;evaluated_through:string})=>Date.parse(o.recorded_at)>asOf||Date.parse(o.evaluated_through)>asOf))return null;
  for(const h of row.hypotheses){
   const key=[row.symbol,row.timeframe,h.direction].join(":");
   const g=groups.get(key)??{symbol:row.symbol,interval:row.timeframe,direction:h.direction as Direction,receipts:0,assessed:0,pending:0,censored:0,invalidatedFirst:0,triggerThenInvalidated:0,noTrigger:0,triggerObserved:0,rangeHeld:0,rangeBroken:0};
   g.receipts++;
   const o=row.outcomes.find((o:{direction:string})=>o.direction===h.direction);
   if(!o)g.pending++;
   else if(o.result==="CENSORED")g.censored++;
   else{
    g.assessed++;
    switch(o.result){
     case "INVALIDATED_BEFORE_TRIGGER":g.invalidatedFirst++;break;
     case "TRIGGERED_THEN_INVALIDATED":g.triggerThenInvalidated++;break;
     case "NOT_TRIGGERED":g.noTrigger++;break;
     case "TRIGGERED":g.triggerObserved++;break;
     case "RANGE_HELD":g.rangeHeld++;break;
     case "RANGE_BROKEN":g.rangeBroken++;break;
     default:return null;
    }
   }
   groups.set(key,g);
  }
 }
 // Show counts, not rates or an inferred quality score. Three resolved receipts
 // is a display threshold only, not a significance or independence threshold.
 return {scope:"LATEST_20_OWNER_RECEIPTS" as const,receipts:review.receiptCount,
  groups:[...groups.values()].sort((a,b)=>b.assessed-a.assessed||a.symbol.localeCompare(b.symbol)||a.interval.localeCompare(b.interval)||a.direction.localeCompare(b.direction)),
  repeated:[...groups.values()].filter(g=>g.assessed>=3&&(g.invalidatedFirst>=2||g.triggerThenInvalidated>=2||g.noTrigger>=2||g.rangeBroken>=2)),
  userActionsMeasured:false as const,independentTrials:false as const,statisticalSignificance:false as const,tradingReturnsMeasured:false as const,behaviorScore:null};
}
