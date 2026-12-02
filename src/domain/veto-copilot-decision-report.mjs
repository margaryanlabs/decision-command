// COP-020A: deterministic unsigned report of completed local research checkpoints.
export function buildDecisionReport(session){
 const fail=reason=>Object.freeze({status:"UNAVAILABLE",reason});
 const ts=n=>Number.isSafeInteger(n)&&n>=1e12&&n<=4102444800000;
 const safe=(s,max)=>typeof s==="string"&&s.length>0&&s.length<=max&&!/[\u0000-\u001f\u007f]/.test(s);
 if(!session||session.version!=="copilot-research-session-v1"||session.localOnly!==true||session.tradeAuthorized!==false||!safe(session.id,128)||!ts(session.startedAt)||!ts(session.expiresAt)||session.expiresAt!==session.startedAt+3600000||!Array.isArray(session.checkpoints)||session.checkpoints.length>12||!["ACTIVE","FINISHED","EXPIRED","CONTEXT_CHANGED","CAPACITY"].includes(session.state))return fail("INVALID_SESSION");
 if(session.state==="ACTIVE")return fail("SESSION_ACTIVE");
 if(!session.checkpoints.length)return fail("NO_CHECKPOINTS");
 let scope;try{scope=JSON.parse(session.scope);}catch{return fail("INVALID_SESSION");}
 if(!Array.isArray(scope)||scope.length!==5||!scope.every(x=>safe(x,128))||!["hyperliquid","binance"].includes(scope[0])||!["spot","perp"].includes(scope[1])||!["5m","15m","1h","4h","1d"].includes(scope[3])||scope[4]!== (scope[0]==="hyperliquid"?"Hyperliquid/candleSnapshot":"Binance/klines"))return fail("INVALID_SESSION");
 const codes=["DIRECTION_CONFLICT","RANGE_NOT_DIRECTION","REPLAY_ONLY","VIEW_BEHIND_ANALYSIS","BROKEN_OBJECT","UNCONFIRMED_OBJECT","OPPOSING_BOS","SHIFT_CANDIDATE"];
 const decisions={WAIT:0,CONTINUE_RESEARCH:0,NO_TRADE:0},findings={},checkpoints=[],closes=new Set();
 let previous=null,directionChanges=0,sameClose=0;
 for(const c of session.checkpoints){
  if(!c||!ts(c.asOf)||!ts(c.capturedAt)||c.capturedAt<session.startedAt||c.capturedAt>=session.expiresAt||c.asOf>c.capturedAt||!safe(c.sliceKey,2048)||c.source!==scope[4]||c.interval!==scope[3]||!safe(c.symbol,128)||!Number.isFinite(c.price)||c.price<=0||!["UP","DOWN","RANGE"].includes(c.direction)||!["UP","DOWN","NEUTRAL"].includes(c.assumption)||!Object.hasOwn(decisions,c.decision)||!(c.focusObjectId===null||safe(c.focusObjectId,256))||!Array.isArray(c.blindCodes)||c.blindCodes.length>codes.length||c.blindCodes.some(x=>!codes.includes(x)||x==="REPLAY_ONLY")||new Set(c.blindCodes).size!==c.blindCodes.length||c.evidenceClass!=="LOCAL_RECONSTRUCTION"||c.revisionNote!==(previous&&c.asOf===previous.asOf?"SAME_CLOSE_NEW_CHECKPOINT":"NEW_CLOSE")||(previous&&(c.symbol!==previous.symbol||c.asOf<previous.asOf||c.capturedAt<previous.capturedAt)))return fail("INVALID_CHECKPOINT");
  if(previous&&c.asOf===previous.asOf){sameClose++;if(c.sliceKey===previous.sliceKey&&c.decision===previous.decision&&c.assumption===previous.assumption)return fail("INVALID_CHECKPOINT");}
  if(previous&&c.asOf>previous.asOf&&c.direction!==previous.direction)directionChanges++;
  decisions[c.decision]++;closes.add(c.asOf);
  for(const code of c.blindCodes)findings[code]=(findings[code]??0)+1;
  const cp=Object.freeze({asOf:c.asOf,capturedAt:c.capturedAt,sliceKey:c.sliceKey,source:c.source,symbol:c.symbol,interval:c.interval,price:c.price,direction:c.direction,assumption:c.assumption,decision:c.decision,focusObjectId:c.focusObjectId,blindCodes:Object.freeze([...c.blindCodes]),revisionNote:c.revisionNote,evidenceClass:"LOCAL_RECONSTRUCTION"});
  checkpoints.push(cp);previous=cp;
 }
 return Object.freeze({status:"LOCAL_REPORT",version:"copilot-decision-report-v1",sessionId:session.id,sessionState:session.state,scope:Object.freeze(scope),startedAt:session.startedAt,scheduledExpiryAt:session.expiresAt,firstCapturedAt:checkpoints[0].capturedAt,lastCapturedAt:previous.capturedAt,checkpointCount:checkpoints.length,distinctCloseCount:closes.size,sameCloseCheckpoints:sameClose,observedDirectionChanges:directionChanges,decisionCounts:Object.freeze(decisions),findingCounts:Object.freeze(findings),lastUserDecision:previous.decision,checkpoints:Object.freeze(checkpoints),notEvaluated:Object.freeze(["SIGNED_SERVER_RECEIPTS","SCENARIO_OUTCOMES","SENTINEL_HISTORY","ACTUAL_EXECUTION_COSTS","PORTFOLIO_RISK","PREDICTIVE_EDGE","TRADING_RETURNS"]),localOnly:true,signed:false,tradeAuthorized:false});
}
