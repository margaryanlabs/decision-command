import {verifiedCandles} from "./shared/veto-ai-dialogue.ts";
import {matchFinancialReference} from "./financial-reference.mjs";
// Session activity projection; not a new market-monitoring engine.
export function watchReceipt(w,observedAt){
 if(!w||w.source!=="LOCAL_ONLY"||w.status!=="CONFIRMED"||typeof w.id!=="string"||!w.id||w.id.length>250||typeof w.symbol!=="string"||!w.symbol||w.symbol.length>80||typeof w.interval!=="string"||w.interval.length>8||!["support","resistance"].includes(w.levelKind)||!Number.isFinite(w.threshold)||w.threshold<=0||![1,2].includes(w.confirmationBars)||!Array.isArray(w.confirmingBars)||w.confirmingBars.length!==w.confirmationBars||!Number.isSafeInteger(w.confirmedAt)||!Number.isSafeInteger(w.createdAt)||!Number.isSafeInteger(observedAt)||w.confirmedAt<=w.createdAt||w.confirmedAt>=observedAt||w.confirmingBars.at(-1)!==w.confirmedAt||w.lastEvaluatedAt!==w.confirmedAt)return null;
 if(w.confirmingBars.some((v,i)=>!Number.isSafeInteger(v)||v<=w.createdAt||(i>0&&v<=w.confirmingBars[i-1])))return null;
 return {id:"watch:"+w.id,kind:"watch",symbol:w.symbol,interval:w.interval,direction:w.levelKind==="resistance"?"ABOVE":"BELOW",level:w.threshold,close:w.confirmedAt,observedAt,source:"Charts local watch",bars:w.confirmationBars};
}
export function appendActivity(previous,receipts){
 const seen=new Set(previous.map(x=>x.id)),next=[...previous];
 for(const row of receipts){if(!row||seen.has(row.id))continue;seen.add(row.id);next.push(row)}
 return next.sort((a,b)=>b.observedAt-a.observedAt||a.id.localeCompare(b.id)).slice(0,100);
}
export function observerStatus({online,visible,chartState}){
 if(!online)return "OFFLINE";
 if(!visible)return "PAUSED";
 if(chartState!=="READY")return "DEGRADED";
 return "CHART_READY";
}

export function researchReceipt(symbol,reply,reference,archived=false){
 if(archived||!Array.isArray(reply?.evidence))return null;
 const market=reply.evidence.find(e=>e.tool==="market")?.payload,chart=verifiedCandles(reply);
 const r=matchFinancialReference(reference,symbol,market,chart);
 if(!r)return null;
 return {id:"research:"+symbol+":"+r.research.receiptId,kind:"research",symbol,interval:"1h",source:"Binance.US Spot",close:r.context.observation.observedMs,observedAt:r.receivedMs,receiptId:r.research.receiptId,decision:"WAIT"};
}
