// COP-019A: ephemeral user research checkpoints, not a prospective server receipt.
export function createResearchSession(){
 let session=null;
 const snapshot=()=>session;
 const scopeOf=p=>p?.status==="READY_LOCAL"&&p.scope?.replay===false&&["hyperliquid","binance"].includes(p.scope.venue)&&["spot","perp"].includes(p.scope.market_type)&&typeof p.scope.instrument==="string"&&p.scope.instrument.length<=64&&typeof p.scope.timeframe==="string"&&typeof p.source==="string"?JSON.stringify([p.scope.venue,p.scope.market_type,p.scope.instrument,p.scope.timeframe,p.source]):null;
 const symbolOf=p=>p.scope.venue==="hyperliquid"?p.scope.instrument:"BINANCE:"+(p.scope.market_type==="spot"?"SPOT":"USDM")+":"+p.scope.instrument;
 const valid=(p,c,now)=>!!scopeOf(p)&&c?.symbol===symbolOf(p)&&p.source===(p.scope.venue==="hyperliquid"?"Hyperliquid/candleSnapshot":"Binance/klines")&&c?.result?.status==="READY"&&c.replaying===false&&Number.isSafeInteger(c.result.lastCloseTime)&&c.result.lastCloseTime>=1e12&&c.asOf===c.result.lastCloseTime+1&&p.scope.anchor_close_ms===c.asOf&&p.scope.timeframe===c.interval&&Number.isSafeInteger(now)&&now>=c.asOf&&now<=4102444800000&&typeof p.sliceKey==="string"&&p.sliceKey.length>0&&p.sliceKey.length<=2048&&["UP","DOWN","RANGE"].includes(c.result.direction)&&Number.isFinite(c.result.latestPrice)&&c.result.latestPrice>0;
 const end=reason=>{if(session?.state==="ACTIVE")session=Object.freeze({...session,state:reason});return session;};
 return Object.freeze({
  start(p,c,now,id){
   if(session?.state==="ACTIVE"||!valid(p,c,now)||typeof id!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(id))return false;
   session=Object.freeze({version:"copilot-research-session-v1",id,scope:scopeOf(p),startedAt:now,expiresAt:now+3600000,state:"ACTIVE",checkpoints:Object.freeze([]),localOnly:true,tradeAuthorized:false});
   return true;
  },
  reconcile(p,now){
   if(session?.state!=="ACTIVE")return session;
   if(!Number.isSafeInteger(now)||now>=session.expiresAt)return end("EXPIRED");
   if(scopeOf(p)!==session.scope)return end("CONTEXT_CHANGED");
   return session;
  },
  capture(p,c,now,decision,review){
   if(!session||session.state!=="ACTIVE")return false;
   if(!Number.isSafeInteger(now)||now>=session.expiresAt){end("EXPIRED");return false;}
   if(scopeOf(p)!==session.scope){end("CONTEXT_CHANGED");return false;}
   if(!valid(p,c,now)||now<session.startedAt||!["WAIT","CONTINUE_RESEARCH","NO_TRADE"].includes(decision)||review?.status!=="LOCAL_REVIEW"||review.asOf!==c.asOf||review.sliceKey!==p.sliceKey||review.source!==p.source||!["UP","DOWN","NEUTRAL"].includes(review.assumption)||review.decision!=="WAIT"||review.grantsExecutionAuthority!==false||!Array.isArray(review.findings)||review.findings.length>16)return false;
   const prior=session.checkpoints.at(-1);
   if(prior&&(c.asOf<prior.asOf||now<prior.capturedAt))return false;
   if(prior&&c.asOf===prior.asOf&&p.sliceKey===prior.sliceKey&&decision===prior.decision&&review.assumption===prior.assumption)return false;
   if(session.checkpoints.length>=12){end("CAPACITY");return false;}
   const focus=p.focus?.kind==="OBJECT"?p.focus.id:null;
   if(focus!==null&&(typeof focus!=="string"||focus.length>256))return false;
   const codes=review.findings.map(f=>f.code);
   if(codes.some(x=>!["DIRECTION_CONFLICT","RANGE_NOT_DIRECTION","REPLAY_ONLY","VIEW_BEHIND_ANALYSIS","BROKEN_OBJECT","UNCONFIRMED_OBJECT","OPPOSING_BOS","SHIFT_CANDIDATE"].includes(x)))return false;
   const checkpoint=Object.freeze({asOf:c.asOf,capturedAt:now,sliceKey:p.sliceKey,source:p.source,symbol:c.symbol,interval:c.interval,price:c.result.latestPrice,direction:c.result.direction,decision,assumption:review.assumption,focusObjectId:focus,blindCodes:Object.freeze([...new Set(codes)]),revisionNote:prior&&c.asOf===prior.asOf?"SAME_CLOSE_NEW_CHECKPOINT":"NEW_CLOSE",evidenceClass:"LOCAL_RECONSTRUCTION"});
   session=Object.freeze({...session,checkpoints:Object.freeze([...session.checkpoints,checkpoint])});
   return true;
  },
  finish(){return end("FINISHED");},
  clear(){session=null;},
  snapshot
 });
}
