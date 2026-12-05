import {settleOnAbort} from "./abortable-request.mjs";
export function projectDecisionMemory(raw,reviewReceipts){
 if(!raw||raw.ok!==true||raw.scope!=="PROSPECTIVE_RECEIPTS_ONLY"||raw.calibration!==null||!Array.isArray(raw.receipts)||raw.receipts.length>20)return null;
 let review;try{review=reviewReceipts(raw.receipts)}catch{return null}
 if(!review||!["EMPTY","PENDING","DESCRIPTIVE"].includes(review.state)||review.fullHistory!==false||review.tradingReturnsMeasured!==false||review.eligibleForLive!==false||review.receiptCount!==raw.receipts.length)return null;
 const fields=["version","scope","state","reason","receiptCount","hypothesisCount","assessedCount","pendingCount","censoredCount","conditionalTriggerCount","invalidatedCount","notTriggeredCount","rangeHeldCount","rangeBrokenCount","independentProof","calibratedAccuracy","tradingReturnsMeasured","fullHistory","eligibleForLive"];
 if(!raw.review||fields.some(k=>raw.review[k]!==review[k]))return null;
 for(const d of ["bullish","bearish","neutral"])for(const k of ["total","assessed","pending"])if(raw.review.byDirection?.[d]?.[k]!==review.byDirection?.[d]?.[k])return null;
 return {review,records:raw.receipts.map(x=>({id:x.receipt_id,symbol:x.symbol,timeframe:x.timeframe,recordedAt:x.recorded_at,observedAt:x.observed_close_at,price:x.observed_price,hypotheses:x.hypotheses.map(h=>h.direction),outcomes:x.outcomes.map(o=>({direction:o.direction,result:o.result,evaluatedThrough:o.evaluated_through,recordedAt:o.recorded_at}))})),researchState:["DISABLED","UNAVAILABLE","PLAN_REQUIRED","READY"].includes(raw.v176State)?raw.v176State:"UNAVAILABLE"};
}
export async function readDecisionMemory(fetcher,token,signal){
 if(typeof token!=="string"||!token.trim())return {state:"signed-out"};
 if(signal?.aborted)return {state:"cancelled"};
 try{return await settleOnAbort(signal,async()=>{
 const r=await fetcher("https://vetointelligence.com/api/charts-memory",{method:"GET",headers:{Authorization:"Bearer "+token,Accept:"application/json"},credentials:"omit",redirect:"error",cache:"no-store",signal});
 if(signal?.aborted)return {state:"cancelled"};
 if(r.status===401)return {state:"signed-out"};
 if(r.status===403)return {state:"restricted"};
 if(r.status!==200)return {state:"unavailable"};
 const data=await r.json();
 if(signal?.aborted)return {state:"cancelled"};
 return data?.ok===true?{state:"received",data}:{state:"unavailable"};
 })}catch{return {state:signal?.aborted?"cancelled":"unavailable"}}
}

export const MEMORY_OUTCOMES=Object.freeze(["PENDING","CENSORED","TRIGGERED","TRIGGERED_THEN_INVALIDATED","INVALIDATED_BEFORE_TRIGGER","NOT_TRIGGERED","RANGE_HELD","RANGE_BROKEN"]);
export function scopedDecisionMemory(entry,epoch,current){return current===true&&Number.isSafeInteger(epoch)&&entry?.epoch===epoch?entry.memory:null}
// Filter the admitted bounded archive, never classify outcomes based on today's price or clock.
export function filterDecisionMemory(memory,symbol="ALL",outcome="ALL"){
 if(!Array.isArray(memory?.records)||memory.records.length>20||!["ALL","BTC","ETH","SOL"].includes(symbol)||!(outcome==="ALL"||MEMORY_OUTCOMES.includes(outcome)))return [];
 return memory.records.filter(r=>{
  if(!Array.isArray(r?.hypotheses)||!Array.isArray(r.outcomes)||(symbol!=="ALL"&&r.symbol!==symbol))return false;
  return outcome==="ALL"||r.hypotheses.some(h=>(r.outcomes.find(o=>o.direction===h)?.result??"PENDING")===outcome);
 }).sort((a,b)=>Date.parse(b.recordedAt)-Date.parse(a.recordedAt)||a.id.localeCompare(b.id));
}
