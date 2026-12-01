// COP-016A: local evidence coverage review; no new prediction or challenge backend.
export function inspectBlindSpots(context,projection,assumption){
 const unavailable=reason=>Object.freeze({status:"UNAVAILABLE",reason,findings:Object.freeze([]),decision:"WAIT",grantsExecutionAuthority:false});
 if(!["UP","DOWN","NEUTRAL"].includes(assumption)||projection?.status!=="READY_LOCAL"||context?.result?.status!=="READY"||!Array.isArray(context.result.rows)||!Array.isArray(context.objects)||typeof context.replaying!=="boolean")return unavailable("CONTEXT");
 const r=context.result,rows=r.rows,last=r.lastCloseTime;
 if(!Number.isSafeInteger(last)||last<1e12||context.asOf!==last+1||rows.at(-1)?.closeTime!==last||projection.scope?.anchor_close_ms!==context.asOf||projection.scope.replay!==context.replaying||projection.scope.timeframe!==context.interval||!["UP","DOWN","RANGE"].includes(r.direction)||rows.length<60||rows.length>700)return unavailable("CONTEXT");
 const times=new Set(rows.map(x=>x.closeTime));
 if(times.size!==rows.length||rows.some((x,i)=>!Number.isSafeInteger(x.closeTime)||x.closeTime>last||(i>0&&x.closeTime<=rows[i-1].closeTime)))return unavailable("DATA");
 const findings=[];
 const add=(code,priority,evidence)=>findings.push(Object.freeze({code,priority,evidence:Object.freeze(evidence)}));
 if(assumption!=="NEUTRAL"&&r.direction!=="RANGE"&&assumption!==r.direction)add("DIRECTION_CONFLICT","ATTENTION",{assumption,direction:r.direction,closeTime:last});
 if(assumption!=="NEUTRAL"&&r.direction==="RANGE")add("RANGE_NOT_DIRECTION","REVIEW",{assumption,direction:r.direction,closeTime:last});
 if(context.replaying)add("REPLAY_ONLY","ATTENTION",{closeTime:last});
 const visible=context.visibleWindow?.lastCloseTime;
 if(Number.isSafeInteger(visible)&&times.has(visible)&&visible<last)add("VIEW_BEHIND_ANALYSIS","REVIEW",{visibleClose:visible,closeTime:last});
 const focus=projection.focus;
 if(focus?.kind==="OBJECT"){
  if(focus.state==="BROKEN")add("BROKEN_OBJECT","ATTENTION",{objectId:focus.id,closeTime:focus.confirmedAt});
  if(focus.state==="CANDIDATE")add("UNCONFIRMED_OBJECT","REVIEW",{objectId:focus.id,closeTime:focus.confirmedAt});
 }
 const events=context.objects.filter(o=>o?.kind==="structure_event"&&o.symbol===context.symbol&&o.interval===context.interval&&o.source===projection.source&&o.asOf===context.asOf&&o.confirmedAt===last&&o.price===rows.at(-1).close&&typeof o.id==="string"&&Array.isArray(o.candleRefs)&&o.candleRefs.includes(last)&&o.candleRefs.every(t=>times.has(t))&&Array.isArray(o.anchors)&&o.anchors.length===2&&o.anchors.every(a=>times.has(a.time)&&times.has(a.confirmedAt)&&a.time<=a.confirmedAt&&a.confirmedAt<=last)&&o.anchors[0].confirmedAt<last&&o.anchors[1].time===last&&o.anchors[1].price===o.price);
 for(const o of events.slice(0,4)){
  if(o.state==="CONFIRMED"&&["BOS_UP","BOS_DOWN"].includes(o.label)&&assumption!=="NEUTRAL"&&o.label!=="BOS_"+assumption)add("OPPOSING_BOS","ATTENTION",{objectId:o.id,label:o.label,assumption,closeTime:last});
  else if(o.state==="CANDIDATE"&&["SHIFT? UP","SHIFT? DOWN"].includes(o.label))add("SHIFT_CANDIDATE","REVIEW",{objectId:o.id,label:o.label,closeTime:last});
 }
 return Object.freeze({status:"LOCAL_REVIEW",sliceKey:projection.sliceKey,source:projection.source,assumption,asOf:context.asOf,findings:Object.freeze(findings),coverage:Object.freeze(["CLOSED_OHLCV_ONLY","ORDER_BOOK_NOT_EVALUATED","DERIVATIVES_NOT_EVALUATED","NEWS_NOT_EVALUATED","EXECUTION_COSTS_NOT_EVALUATED","PORTFOLIO_RISK_NOT_EVALUATED","EDGE_NOT_EVALUATED"]),decision:"WAIT",grantsExecutionAuthority:false});
}
