import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { projectExperienceObservation } from "../src/domain/experience-observation.ts";

const now = Date.parse("2026-10-11T12:00:00Z");
const base = {
  symbol: "BTC", price: 105000, priceState: "LIVE", priceUpdatedAt: now - 30_000,
  change24h: 1.25, state: "WAIT", updatedAt: now - 18_000,
  isLive: true, hydrating: false, evidencePhase: "LIVE",
  confidence: 81, evidenceCoverage: 88, safetyScore: 78,
  modelVersion: "policy-v3", reasonCodes: ["NO_VALID_EDGE"],
  nextTrigger: "Await new evidence",
};
const project = (updates={}, symbol="BTC") => projectExperienceObservation({ ...base, ...updates },symbol,now);
test("current source-backed observation shows separate quote and VETO decision timestamps",()=>{
  const r=project();
  assert.equal(r.priceStatus,"CURRENT");
  assert.equal(r.decisionStatus,"CURRENT");
  assert.equal(r.price,105000);
  assert.equal(r.decision,"WAIT");
  assert.equal(r.confidence,81);
  assert.equal(r.decisionUpdatedAt,now-18_000);
});
test("stale decision can never be shown as current or keep old confidence",()=>{
  const r=project({updatedAt:now-90_000});
  assert.equal(r.decisionStatus,"STALE");
  assert.equal(r.decision,null);
  assert.equal(r.confidence,null);
  assert.equal(r.safetyScore,null);
  assert.equal(r.priceStatus,"CURRENT");
});
test("a stale quote is clearly labeled independently of fresh decision",()=>{
  const r=project({priceUpdatedAt:now-240_000,priceState:"STALE"});
  assert.equal(r.priceStatus,"STALE");
  assert.equal(r.price,105000);
  assert.equal(r.decisionStatus,"CURRENT");
});
test("future quote cannot be passed through read-only viewer",()=>{
  const r=project({priceUpdatedAt:now+90_000});
  assert.equal(r.priceStatus,"UNAVAILABLE");
  assert.equal(r.price,null);
  assert.equal(r.change24h,null);
});
test("cached and reconnecting decisions do not regain authority",()=>{
  const r=project({hydrating:true});
  assert.notEqual(r.decisionStatus,"CURRENT");
  assert.equal(r.decision,null);
  assert.equal(r.evidenceCoverage,null);
});
test("malformed observed data and wrong symbol fail closed",()=>{
  assert.equal(projectExperienceObservation(null,"BTC",now).decision,"" || null);
  assert.equal(project({price:-1}).price,null);
  assert.equal(project({confidence:NaN,evidenceCoverage:200,safetyScore:-1}).confidence,null);
  assert.equal(project({confidence:NaN,evidenceCoverage:200,safetyScore:-1}).evidenceCoverage,null);
  assert.equal(project({}, "ETH").decision,null);
  assert.equal(project({}, "DOGE").price,null);
  assert.equal(project({state:"ALLOW"}).decision,null);
});
test("reason-code display is bounded and excludes malformed entries",()=>{
  const r=project({reasonCodes:["SOURCE_A",7,"X".repeat(200),"SOURCE_B","SOURCE_C","SOURCE_D","SOURCE_E"]});
  assert.deepEqual(r.reasonCodes,["SOURCE_A","SOURCE_B","SOURCE_C","SOURCE_D"]);
});
const lab=readFileSync("src/routes/experience-lab.tsx","utf8");
const observer=readFileSync("src/components/public/veto-experience-observed.tsx","utf8");
test("public VETO observations are read-only and can never set sample evidence permission",()=>{
  assert.match(lab,/marketView==="observed"/);
  assert.match(lab,/VetoExperienceObserved/);
  assert.match(lab,/marketView==="simulation"/);
  assert.doesNotMatch(observer,/onEvidenceChange|onPositionChange|fetch\([^\n]*POST/);
  assert.match(observer,/observedClosedCandles/);
  assert.match(observer,/useDecisionRadar/);
  assert.match(observer,/projectExperienceObservation/);
  assert.match(lab,/PUBLIC OBSERVATIONS ARE NOT INCLUDED/);
});
