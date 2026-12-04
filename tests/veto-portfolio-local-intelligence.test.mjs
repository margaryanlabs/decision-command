import test from "node:test";
import assert from "node:assert/strict";
import {summarizePortfolioPerformance} from "../src/domain/veto-portfolio-performance.ts";
import {localPortfolioIntelligence} from "../src/domain/veto-portfolio-local-intelligence.ts";
test("local intelligence reports gaps and unverified inputs without private balances",()=>{
 const p=summarizePortfolioPerformance("date,value,external_flow\n2026-11-25,100,0\n2026-11-28,90,0\n2026-11-29,99,0");
 const r=localPortfolioIntelligence(p);
 assert.equal(r.observations,2);assert.equal(r.incompleteDates,2);assert.equal(r.tailRiskState,"insufficient");assert.equal(r.tailRiskObservations,1);
 assert.equal(r.performanceDirection,"NEGATIVE");assert.equal(r.verifiedAccount,false);assert.equal(r.probability,null);
 assert.equal(r.authorizesTrade,false);assert.equal(Object.hasOwn(r,"history"),false);assert.equal(Object.hasOwn(r,"closingValue"),false);
});
