// COP-022A: exact contiguous replay prefix, reuse canonical Decision Delta. No present-day archive.
export function historicalPrefix(context,projection,barsBack){
 const bad=reason=>Object.freeze({status:"UNAVAILABLE",reason});
 const steps={"5m":300000,"15m":900000,"1h":3600000,"4h":14400000,"1d":86400000};
 if(context?.replaying!==true||projection?.status!=="READY_LOCAL"||projection.remote!=="REPLAY_BLOCKED"||projection.scope?.replay!==true||projection.scope.anchor_close_ms!==context.asOf||projection.scope.timeframe!==context.interval||context.result?.status!=="READY"||!["Hyperliquid/candleSnapshot","Binance/klines"].includes(projection.source))return bad("CONTEXT");
 const step=steps[context.interval],rows=context.result.rows;
 if(!step||![1,5,12,24].includes(barsBack)||!Array.isArray(rows)||rows.length<60+barsBack||rows.length>500)return bad("INSUFFICIENT");
 const last=rows.at(-1)?.closeTime;
 if(!Number.isSafeInteger(last)||last<1e12||context.asOf!==last+1||context.result.lastCloseTime!==last)return bad("CONTEXT");
 if(rows.some((r,i)=>!r||!Number.isSafeInteger(r.openTime)||!Number.isSafeInteger(r.closeTime)||r.closeTime-r.openTime!==step-1||r.closeTime>last||(i>0&&r.openTime!==rows[i-1].closeTime+1)||![r.open,r.high,r.low,r.close].every(v=>Number.isFinite(v)&&v>0)||r.high<Math.max(r.open,r.close)||r.low>Math.min(r.open,r.close)||!Number.isFinite(r.volume)||r.volume<0))return bad("NONCONTIGUOUS_OR_INVALID");
 const copy=rows.map(r=>Object.freeze({openTime:r.openTime,closeTime:r.closeTime,open:r.open,high:r.high,low:r.low,close:r.close,volume:r.volume,trades:r.trades}));
 return Object.freeze({status:"READY_PREFIX",source:projection.source,sliceKey:projection.sliceKey,asOf:context.asOf,earlierClose:copy.at(-1-barsBack).closeTime,currentClose:last,barsBack,rows:Object.freeze(copy)});
}
export function projectHistoricalDelta(prefix,delta){
 const bad=()=>Object.freeze({status:"UNAVAILABLE",reason:"DELTA_MISMATCH"});
 if(prefix?.status!=="READY_PREFIX"||delta?.status!=="READY"||delta.barsBack!==prefix.barsBack||delta.earlierTime!==prefix.earlierClose||delta.currentTime!==prefix.currentClose)return bad();
 const fields=["openTime","closeTime","open","high","low","close","volume","trades"];
 const matches=(result,rows)=>result?.status==="READY"&&result.lastCloseTime===rows.at(-1)?.closeTime&&result.latestPrice===rows.at(-1)?.close&&Array.isArray(result.rows)&&result.rows.length===rows.length&&result.rows.every((r,i)=>r&&fields.every(k=>r[k]===rows[i][k]));
 if(!matches(delta.before,prefix.rows.slice(0,-prefix.barsBack))||!matches(delta.after,prefix.rows)||!["UP","DOWN","RANGE"].includes(delta.before.direction)||!["UP","DOWN","RANGE"].includes(delta.after.direction)||delta.change?.directionBefore!==delta.before.direction||delta.change.directionAfter!==delta.after.direction||delta.change.directionChanged!==(delta.before.direction!==delta.after.direction))return bad();
 const metric=x=>x===null||Number.isFinite(x);
 if(!["pricePct","atrPct","rsiPoints"].every(k=>metric(delta.change[k]))||!Array.isArray(delta.levelEvents)||delta.levelEvents.length>32)return bad();
 const levels=[];
 for(const e of delta.levelEvents){
  if(!["ADDED","NO_LONGER_DETECTED","UPDATED"].includes(e.kind)||!["support","resistance"].includes(e.side))return bad();
  const valid=(v,max)=>v&&v.kind===e.side&&Number.isFinite(v.price)&&v.price>0&&Number.isSafeInteger(v.lastTime)&&v.lastTime<=max;
  if(e.kind==="ADDED"?e.before!==null||!valid(e.after,prefix.currentClose):e.kind==="NO_LONGER_DETECTED"?e.after!==null||!valid(e.before,prefix.earlierClose):!valid(e.before,prefix.earlierClose)||!valid(e.after,prefix.currentClose))return bad();
  levels.push(Object.freeze({kind:e.kind,side:e.side,before:e.before?.price??null,after:e.after?.price??null}));
 }
 return Object.freeze({status:"HISTORICAL_RECONSTRUCTION",source:prefix.source,sliceKey:prefix.sliceKey,earlierClose:prefix.earlierClose,currentClose:prefix.currentClose,barsBack:prefix.barsBack,change:Object.freeze({pricePct:delta.change.pricePct,atrPct:delta.change.atrPct,rsiPoints:delta.change.rsiPoints,directionBefore:delta.change.directionBefore,directionAfter:delta.change.directionAfter}),levels:Object.freeze(levels),recordedForecast:false,historicalVintageVerified:false,tradeAuthorized:false});
}
