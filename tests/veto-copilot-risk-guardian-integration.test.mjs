import {test} from "node:test";
import assert from "node:assert/strict";
import {tradeRiskPreview,reviewChartPositionDraft,chartPositionNotionalCap} from "../src/domain/veto-trade-risk-preview.ts";
import {reviewGuardian} from "../src/domain/veto-copilot-risk-guardian.mjs";

const draft={side:"LONG",entry:100,stop:95,target:115,positionUsd:100,accountEquityUsd:1000,maxAccountRiskPct:1,estimatedRoundTripCostPct:1};
const run=(input,minimum=null,derivative=false)=>{
 const preview=tradeRiskPreview(input);
 const review=reviewChartPositionDraft({ready:true,preview,buyingPowerCap:chartPositionNotionalCap(input.accountEquityUsd,derivative,input.leverage)});
 return reviewGuardian(review,preview,minimum);
};
test("COP-017A integration with canonical position risk math",()=>{
 assert.equal(run(draft,2).state,"MODEL_REVIEW_ONLY");
 assert.ok(run(draft,3).findings.includes("NET_RR_BELOW_POLICY"));
 assert.ok(run({...draft,positionUsd:1000},2).findings.includes("RISK_LIMIT_EXCEEDED"));
 const {estimatedRoundTripCostPct,...withoutCosts}=draft;
 const missing=run(withoutCosts,2);
 assert.ok(missing.findings.includes("COSTS_UNSPECIFIED"));
 assert.ok(missing.findings.includes("NET_RR_UNAVAILABLE"));
 assert.ok(run({...draft,target:100.5},null).findings.includes("NET_TARGET_NONPOSITIVE"));
 assert.ok(run({...draft,leverage:10},null,true).findings.includes("HIGH_LEVERAGE_REVIEW"));
 assert.ok(run({...draft,stop:105},2).findings.includes("INVALID_DRAFT"));
 assert.equal(run(draft,2).tradeAuthorized,false);
 assert.equal(run(draft,2).firewallAdmission,"NOT_REQUESTED");
});
