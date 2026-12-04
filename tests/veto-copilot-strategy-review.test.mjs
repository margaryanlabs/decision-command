import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectStrategyReview} from '../src/domain/veto-copilot-strategy-review.mjs';
function cases(check){
 const t=1800000000000,span=3600000,bars=300;
 const entries=["MOMENTUM_PROXY","REVERSION_PROXY","BREAKOUT_PROXY"].map((strategy,i)=>({strategy,closedTrades:i===0?10:40,matchedFolds:3,betterThanControlFolds:2,meanDeltaVsControlPp:1,worstDeltaVsControlPp:-1,status:i===0?"INSUFFICIENT_SAMPLE":"MIXED_FOLDS",eligibleForLive:false}));
 const report={status:"RESEARCH_ONLY",independentProof:false,eligibleForLive:false,usesRealFunding:false,source:{symbol:"BTC",interval:"1h",bars,firstAt:t,lastAt:t+bars*span-1,asOf:t+bars*span,spanMs:span},fundingMethod:"FLAT_ASSUMPTION",fundingRateCount:0,costs:{feeBps:7,slippageBps:5,fundingBpsPer8h:2},minTradesToConsider:30,results:entries.map(e=>({strategy:e.strategy,closedTrades:e.closedTrades}))};
 const proof={version:"veto-proof-desk/1.0",state:"HISTORICAL_DESCRIPTIVE",reason:"MATCHED_HISTORICAL_FOLDS",symbol:"BTC",interval:"1h",baseline:"BUY_HOLD",comparator:"SAME_WINDOW_SAME_COST_MODEL",foldCount:3,independentProof:false,eligibleForLive:false,entries};
 const run=(r=report,p=proof)=>projectStrategyReview(r,p);
 check(run().status==="HISTORICAL_REVIEW"&&run().entries.length===3,"valid");
 check(run().entries[0].status==="INSUFFICIENT_SAMPLE","sample");
 check(run().decision==="WAIT"&&!run().tradeAuthorized&&!run().independentProof,"no authority");
 check(run({...report,status:"INVALID_FUNDING"}).reason==="SOURCE","funding gap");
 check(run({...report,usesRealFunding:true}).reason==="SOURCE","estimated funding");
 check(run({...report,source:{...report.source,lastAt:report.source.asOf}}).reason==="SOURCE","future");
 check(run(report,{...proof,symbol:"ETH"}).reason==="PROOF","scope");
 check(run(report,{...proof,entries:[entries[0],entries[0],entries[2]]}).reason==="PROOF","duplicates");
 check(run(report,{...proof,entries:[{...entries[0],status:"DESCRIPTIVE_ONLY"},...entries.slice(1)]}).reason==="PROOF","cannot upgrade");
 check(run(report,{...proof,entries:[{...entries[0],closedTrades:11},...entries.slice(1)]}).reason==="PROOF","mismatched sample");
 check(run(report,{...proof,eligibleForLive:true}).reason==="PROOF","live");
 check(Object.isFrozen(run().entries[0]),"immutable");
}
test('COP-023A canonical strategy review boundary',()=>cases((ok,l)=>assert.ok(ok,l)));
