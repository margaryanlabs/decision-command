import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildDecisionReport} from '../src/domain/veto-copilot-decision-report.mjs';
function cases(check){
 const t=1800000000000,s={version:"copilot-research-session-v1",id:"s",scope:JSON.stringify(["hyperliquid","perp","BTC","5m","Hyperliquid/candleSnapshot"]),startedAt:t+2,expiresAt:t+3600002,state:"FINISHED",localOnly:true,tradeAuthorized:false};
 const a={asOf:t+1,capturedAt:t+3,sliceKey:"a",source:"Hyperliquid/candleSnapshot",symbol:"BTC",interval:"5m",price:100,direction:"UP",assumption:"DOWN",decision:"WAIT",focusObjectId:null,blindCodes:["DIRECTION_CONFLICT"],revisionNote:"NEW_CLOSE",evidenceClass:"LOCAL_RECONSTRUCTION"};
 const b={...a,capturedAt:t+4,decision:"NO_TRADE",revisionNote:"SAME_CLOSE_NEW_CHECKPOINT"};
 const c={...a,asOf:t+300001,capturedAt:t+300002,sliceKey:"b",direction:"DOWN",decision:"CONTINUE_RESEARCH",blindCodes:[],revisionNote:"NEW_CLOSE"};
 const run=(rows=[a,b,c],patch={})=>buildDecisionReport({...s,checkpoints:rows,...patch});
 const r=run();
 check(r.status==="LOCAL_REPORT"&&r.checkpointCount===3&&r.distinctCloseCount===2&&r.sameCloseCheckpoints===1,"distinct observations");
 check(r.decisionCounts.WAIT===1&&r.decisionCounts.NO_TRADE===1&&r.lastUserDecision==="CONTINUE_RESEARCH","user decisions");
 check(r.findingCounts.DIRECTION_CONFLICT===2&&r.observedDirectionChanges===1,"checkpoint counts not independent evidence");
 check(r.notEvaluated.includes("TRADING_RETURNS")&&r.signed===false&&r.tradeAuthorized===false,"no authority");
 check(run([]).reason==="NO_CHECKPOINTS","empty");
 check(run([a],{state:"ACTIVE"}).reason==="SESSION_ACTIVE","finish first");
 check(run([a,{...a,capturedAt:t+4,revisionNote:"SAME_CLOSE_NEW_CHECKPOINT"}]).reason==="INVALID_CHECKPOINT","duplicate");
 check(run([a,{...b,source:"Binance/klines"}]).reason==="INVALID_CHECKPOINT","foreign source");
 check(run([a,{...b,capturedAt:s.expiresAt}]).reason==="INVALID_CHECKPOINT","late");
 check(run([a,{...b,blindCodes:["REPLAY_ONLY"]}]).reason==="INVALID_CHECKPOINT","replay");
 check(run([a,{...b,decision:"BUY"}]).reason==="INVALID_CHECKPOINT","order");
 check(run([a,{...b,symbol:"ETH"}]).reason==="INVALID_CHECKPOINT","mixed asset");
 check(run([a],{tradeAuthorized:true}).reason==="INVALID_SESSION","authority");
 check(run([a],{scope:"malformed"}).reason==="INVALID_SESSION","scope");
 check(run([a,{...b,extra:"ignore"}]).checkpoints[1].extra===undefined,"allowlisted projection");
 check(Object.isFrozen(r.checkpoints)&&Object.isFrozen(r.checkpoints[0].blindCodes),"immutable");
}
test('COP-020A bounded local decision report',()=>cases((ok,l)=>assert.ok(ok,l)));
