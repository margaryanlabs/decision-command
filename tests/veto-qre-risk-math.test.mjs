import test from "node:test";
import assert from "node:assert/strict";
import {tradeRiskPreview,tradeRiskBudgetPreview,reviewChartPositionDraft} from "../src/domain/veto-trade-risk-preview.ts";
import {reviewGuardian} from "../src/domain/veto-copilot-risk-guardian.mjs";
import {chartSetupPlan} from "../src/domain/chart-decision-cockpit.ts";
test("guardian compares exact net reward/risk rather than rounded display",()=>{
 const input={side:"LONG",entry:100,stop:99,target:101.4996,positionUsd:1000,accountEquityUsd:1000,maxAccountRiskPct:2,estimatedRoundTripCostPct:0};
 const p=tradeRiskPreview(input),review=reviewChartPositionDraft({ready:true,preview:p,buyingPowerCap:1000});
 assert.equal(p.netRiskRewardRatio,1.5);
 assert.ok(p.netRiskRewardRatioUnrounded<1.5);
 assert.ok(reviewGuardian(review,p,1.5).findings.includes("NET_RR_BELOW_POLICY"));
 assert.equal(reviewGuardian(review,p,1.499).state,"MODEL_REVIEW_ONLY");
 assert.ok(reviewGuardian(review,{...p,netRiskRewardRatioUnrounded:undefined},1.5).findings.includes("NET_RR_UNAVAILABLE"));
 assert.equal(p.authorizesTrade,false);
 const q=tradeRiskPreview({...input,target:102,estimatedRoundTripCostPct:.2});
 assert.equal(q.estimatedStopLossUsd,10);
 assert.equal(q.estimatedRoundTripCostUsd,2);
 assert.equal(q.estimatedTotalLossUsd,12);
 assert.equal(q.estimatedNetTargetProfitUsd,18);
 assert.ok(Math.abs(q.netRiskRewardRatioUnrounded-1.5)<1e-12);
});
test("reverse budget ceiling remains in forward domain and within exact risk across long and short",()=>{
 for(const side of ["LONG","SHORT"])for(const entry of [0.01,100,60000])for(const distance of [.00001,.005,.1])for(const cost of [0,.03,.2,1.23]){
  const stop=entry*(1+(side==="LONG"?-1:1)*distance),equity=12345.67,riskBudgetPct=1.37;
  const b=tradeRiskBudgetPreview({side,entry,stop,accountEquityUsd:equity,riskBudgetPct,estimatedRoundTripCostPct:cost,maxNotionalUsd:equity*5});
  assert.ok(b);
  const n=b.hypotheticalNotionalCeilingUsd;
  assert.ok(n<=equity*5&&n<=1e9);
  const p=tradeRiskPreview({side,entry,stop,positionUsd:n,accountEquityUsd:equity,maxAccountRiskPct:riskBudgetPct,estimatedRoundTripCostPct:cost});
  assert.ok(p);
  assert.ok(!p.warnings.includes("STATED_ACCOUNT_RISK_LIMIT_EXCEEDED"));
  assert.ok(n*(Math.abs(entry-stop)/entry*100)/100+n*cost/100<=equity*riskBudgetPct/100);
  assert.equal(p.authorizesTrade,false);
 }
 const b=tradeRiskBudgetPreview({side:"LONG",entry:100,stop:99.99,accountEquityUsd:1e9,riskBudgetPct:1,estimatedRoundTripCostPct:0});
 assert.equal(b.hypotheticalNotionalCeilingUsd,1e9);
 assert.equal(b.modelNotionalLimitApplied,true);
 assert.equal(tradeRiskBudgetPreview({side:"LONG",entry:100,stop:101,accountEquityUsd:1000,riskBudgetPct:1}),null);
});
test("scenario plans reject malformed geometry and withhold invalid target levels",()=>{
 const track={scenario:{direction:"ABOVE",trigger:100,invalidation:95},targets:[{price:110,evidenceId:"t"},{price:Infinity,evidenceId:"inf"},{price:-1,evidenceId:"negative"},{price:120,evidenceId:""}]};
 const evaluation={state:"CONFIRMED",confirmed:{close:105},evidenceIssue:null};
 const plan=chartSetupPlan(track,evaluation);
 assert.deepEqual(plan.targets,[{price:110,evidenceId:"t",rewardRisk:.5}]);
 assert.equal(plan.stopPct,10/105*100);
 for(const patch of [{trigger:NaN},{trigger:0},{invalidation:-1},{invalidation:Infinity},{direction:"UNKNOWN"}])assert.equal(chartSetupPlan({...track,scenario:{...track.scenario,...patch}},evaluation),null);
 assert.equal(chartSetupPlan(track,{...evaluation,confirmed:{close:Infinity}}),null);
 assert.equal(chartSetupPlan(track,{...evaluation,evidenceIssue:"REVISED"}),null);
 const short=chartSetupPlan({scenario:{direction:"BELOW",trigger:100,invalidation:105},targets:[{price:85,evidenceId:"s"},{price:0,evidenceId:"zero"}]},{...evaluation,confirmed:{close:95}});
 assert.deepEqual(short.targets,[{price:85,evidenceId:"s",rewardRisk:1}]);
});

test("Draft net-profit policy uses exact economics even when display rounds to zero",()=>{
 const input={side:"LONG",entry:100,stop:99,target:100.0001,positionUsd:100,accountEquityUsd:1000,estimatedRoundTripCostPct:0};
 const run=cost=>{
  const p=tradeRiskPreview({...input,estimatedRoundTripCostPct:cost});
  return {p,review:reviewChartPositionDraft({ready:true,preview:p,buyingPowerCap:1000})};
 };
 const positive=run(0);
 assert.equal(positive.p.estimatedNetTargetProfitUsd,0);
 assert.ok(positive.p.netRiskRewardRatioUnrounded>0);
 assert.equal(positive.review.reasons.includes("NET_TARGET_NONPOSITIVE"),false);
 assert.equal(positive.review.state,"MODEL_REVIEW_ONLY");
 const negative=run(.0002);
 assert.ok(negative.p.netRiskRewardRatioUnrounded<0);
 assert.ok(negative.review.reasons.includes("NET_TARGET_NONPOSITIVE"));
 assert.equal(negative.review.state,"WAIT");
 assert.equal(negative.review.tradeAuthorized,false);
 const zero=tradeRiskPreview({...input,target:101,estimatedRoundTripCostPct:1});
 assert.equal(zero.netRiskRewardRatioUnrounded,0);
 assert.ok(reviewChartPositionDraft({ready:true,preview:zero,buyingPowerCap:1000}).reasons.includes("NET_TARGET_NONPOSITIVE"));
});
