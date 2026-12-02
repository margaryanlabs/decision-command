// COP-023A: projection of existing validation and Proof Desk, never new strategy selection.
export function projectStrategyReview(report,proof){
 const fail=reason=>Object.freeze({status:"WITHHELD",reason,tradeAuthorized:false});
 const finite=n=>typeof n==="number"&&Number.isFinite(n);
 const s=report?.source;
 if(report?.status!=="RESEARCH_ONLY"||report.independentProof!==false||report.eligibleForLive!==false||report.usesRealFunding!==false||!s||!["BTC","ETH","SOL"].includes(s.symbol)||!["1h","4h"].includes(s.interval)||!Number.isInteger(s.bars)||s.bars<280||s.bars>500||!Number.isSafeInteger(s.firstAt)||!Number.isSafeInteger(s.lastAt)||!Number.isSafeInteger(s.asOf)||s.firstAt>=s.lastAt||s.lastAt>=s.asOf||s.spanMs!==(s.interval==="1h"?3600000:14400000)||s.lastAt-s.firstAt+1!==s.bars*s.spanMs||!["FLAT_ASSUMPTION","OBSERVED_RATE_ESTIMATE"].includes(report.fundingMethod)||!Number.isInteger(report.fundingRateCount)||report.fundingRateCount<0||!report.costs||!["feeBps","slippageBps","fundingBpsPer8h"].every(k=>finite(report.costs[k])&&report.costs[k]>=0))return fail("SOURCE");
 if(proof?.version!=="veto-proof-desk/1.0"||proof.state!=="HISTORICAL_DESCRIPTIVE"||proof.reason!=="MATCHED_HISTORICAL_FOLDS"||proof.symbol!==s.symbol||proof.interval!==s.interval||proof.baseline!=="BUY_HOLD"||proof.comparator!=="SAME_WINDOW_SAME_COST_MODEL"||proof.foldCount!==3||proof.independentProof!==false||proof.eligibleForLive!==false||!Array.isArray(proof.entries)||proof.entries.length!==3)return fail("PROOF");
 const expected=["MOMENTUM_PROXY","REVERSION_PROXY","BREAKOUT_PROXY"],seen=new Set(),entries=[];
 for(const e of proof.entries){
  if(!e||!expected.includes(e.strategy)||seen.has(e.strategy)||e.eligibleForLive!==false||e.matchedFolds!==3||!Number.isInteger(e.closedTrades)||e.closedTrades<0||!Number.isInteger(e.betterThanControlFolds)||e.betterThanControlFolds<0||e.betterThanControlFolds>3||!finite(e.meanDeltaVsControlPp)||!finite(e.worstDeltaVsControlPp)||e.worstDeltaVsControlPp>e.meanDeltaVsControlPp||!["INSUFFICIENT_SAMPLE","NO_CONTROL_ADVANTAGE","MIXED_FOLDS","DESCRIPTIVE_ONLY"].includes(e.status))return fail("PROOF");
  const status=e.closedTrades<Math.max(30,report.minTradesToConsider)?"INSUFFICIENT_SAMPLE":e.meanDeltaVsControlPp<=0?"NO_CONTROL_ADVANTAGE":e.betterThanControlFolds<3?"MIXED_FOLDS":"DESCRIPTIVE_ONLY";
  const rows=Array.isArray(report.results)?report.results.filter(r=>r.strategy===e.strategy):[];
  if(!Number.isInteger(report.minTradesToConsider)||report.minTradesToConsider<1||e.status!==status||rows.length!==1||rows[0].closedTrades!==e.closedTrades)return fail("PROOF");
  seen.add(e.strategy);entries.push(Object.freeze({strategy:e.strategy,status:e.status,closedTrades:e.closedTrades,matchedFolds:3,betterThanControlFolds:e.betterThanControlFolds,meanDeltaVsControlPp:e.meanDeltaVsControlPp,worstDeltaVsControlPp:e.worstDeltaVsControlPp}));
 }
 return Object.freeze({status:"HISTORICAL_REVIEW",symbol:s.symbol,interval:s.interval,firstAt:s.firstAt,lastAt:s.lastAt,asOf:s.asOf,bars:s.bars,fundingMethod:report.fundingMethod,costs:Object.freeze({...report.costs}),entries:Object.freeze(entries),baseline:"BUY_HOLD",independentProof:false,eligibleForLive:false,tradeAuthorized:false,decision:"WAIT"});
}
