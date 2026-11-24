import test from "node:test";
import assert from "node:assert/strict";
import {portfolioPolicyReview} from "../src/domain/veto-portfolio-policy.ts";
const rows=[{instrumentId:"A",baseUsd:800,proposedUsd:500,shockPct:-20},{instrumentId:"B",baseUsd:200,proposedUsd:500,shockPct:0}];
const limits={maxWeightPct:50,maxStressLossPct:10,maxTurnoverPct:30};
test("exact limits, effective holdings and same-capital turnover",()=>{
  const r=portfolioPolicyReview(rows,limits);
  assert.equal(r.status,"WITHIN_LIMITS");assert.equal(r.authorizesTrade,false);
  assert.deepEqual(r.checks.map(x=>x.value),[50,10,30]);
  assert.equal(r.proposed.effectiveHoldings,2);
  assert.ok(Math.abs(r.base.effectiveHoldings-1/.68)<1e-12);
});
test("each mandate breach is explicit",()=>{
  const r=portfolioPolicyReview(rows,{maxWeightPct:49,maxStressLossPct:9,maxTurnoverPct:29});
  assert.equal(r.status,"BREACH");assert.ok(r.checks.every(x=>x.status==="BREACH"));
});
test("external capital changes do not masquerade as turnover",()=>{
  const r=portfolioPolicyReview([{...rows[0],proposedUsd:600},rows[1]],{maxWeightPct:100,maxStressLossPct:100,maxTurnoverPct:100});
  assert.equal(r.status,"INCOMPLETE");assert.equal(r.checks[2].value,null);assert.equal(r.checks[2].status,"UNAVAILABLE");
});
test("invalid allocations and limits fail closed",()=>{
  for(const input of [[],[rows[0],rows[0]],[{...rows[0],baseUsd:-1}],[{...rows[0],shockPct:-101}],[{...rows[0],proposedUsd:0}]])assert.equal(portfolioPolicyReview(input,limits),null);
  for(const n of [-1,101,NaN,Infinity])assert.equal(portfolioPolicyReview(rows,{...limits,maxTurnoverPct:n}),null);
});
