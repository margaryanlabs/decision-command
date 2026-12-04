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

test("belief revision uses original assumption, not a retrospectively replaced hypothesis",()=>{
 const t=1800000000000,s={version:"copilot-research-session-v1",id:"rev",scope:JSON.stringify(["hyperliquid","perp","BTC","5m","Hyperliquid/candleSnapshot"]),startedAt:t+2,expiresAt:t+3600002,state:"FINISHED",localOnly:true,tradeAuthorized:false};
 const a={asOf:t+1,capturedAt:t+3,sliceKey:"a",source:"Hyperliquid/candleSnapshot",symbol:"BTC",interval:"5m",price:100,direction:"UP",assumption:"UP",decision:"WAIT",focusObjectId:null,blindCodes:[],revisionNote:"NEW_CLOSE",evidenceClass:"LOCAL_RECONSTRUCTION"};
 const b={...a,capturedAt:t+4,assumption:"DOWN",blindCodes:["DIRECTION_CONFLICT"],revisionNote:"SAME_CLOSE_NEW_CHECKPOINT"};
 const c={...a,asOf:t+300001,capturedAt:t+300002,sliceKey:"b",direction:"UP",assumption:"UP",revisionNote:"NEW_CLOSE"};
 const d={...c,asOf:t+600001,capturedAt:t+600002,sliceKey:"c",direction:"DOWN",assumption:"DOWN"};
 const r=buildDecisionReport({...s,checkpoints:[a,b,c,d]});
 assert.equal(r.status,"LOCAL_REPORT");const rev=r.beliefRevisions;
 assert.equal(rev[0].basis,"BASELINE");assert.equal(rev[1].comparison,"NOT_NEW_EVIDENCE");
 assert.equal(rev[1].userRevisedAssumption,true);assert.equal(rev[1].addedFindings[0],"DIRECTION_CONFLICT");
 assert.equal(rev[2].priorAssumption,"DOWN");assert.equal(rev[2].priorHypothesisAtCurrent,"DIRECTION_CONFLICT");
 assert.equal(rev[2].currentRelation,"DIRECTION_CONSISTENT");assert.equal(rev[2].comparison,"UNCHANGED_DIRECTIONAL_RELATION");
 assert.equal(rev[2].removedFindings[0],"DIRECTION_CONFLICT");
 assert.equal(rev[3].comparison,"NEW_DIRECTIONAL_CONFLICT");assert.equal(rev[3].currentRelation,"DIRECTION_CONSISTENT");
 assert.ok(rev.every(x=>x.outcomeVerified===false));assert.ok(Object.isFrozen(rev)&&Object.isFrozen(rev[1].addedFindings));
 assert.equal(buildDecisionReport({...s,checkpoints:[{...a,symbol:"ETH"}]}).reason,"INVALID_CHECKPOINT");
 assert.equal(buildDecisionReport({...s,checkpoints:[a,{...c,direction:"RANGE"}]}).beliefRevisions[1].comparison,"BECAME_INCONCLUSIVE");
 assert.equal(buildDecisionReport({...s,checkpoints:[{...a,assumption:"NEUTRAL"},c]}).beliefRevisions[1].comparison,"NO_PRIOR_DIRECTIONAL_HYPOTHESIS");
 assert.equal(buildDecisionReport({...s,checkpoints:[{...a,assumption:"DOWN"},{...c,direction:"DOWN"}]}).beliefRevisions[1].comparison,"NEW_DIRECTIONAL_CONSISTENCY");
});
