import assert from "node:assert/strict";
import test from "node:test";
import {calculateBalanceScenario} from "../src/domain/education/money-math.ts";

const isBalanced=b=>b.loans+b.reserves===b.deposits+b.equity;

test("loan creation adds an asset and matching deposit liability in Bank A",()=>{
  const s=calculateBalanceScenario("loan_creation",1000);
  assert.equal(s.bankA.loans,1000);
  assert.equal(s.bankA.deposits,1000);
  assert.equal(s.bankB.loans,0);
  assert.ok(isBalanced(s.bankA)&&isBalanced(s.bankB));
});

test("existing-deposit interbank transfer shifts reserves and deposits, without changing loans",()=>{
  const s=calculateBalanceScenario("interbank_payment",1000);
  assert.equal(s.bankA.reserves,-1000);
  assert.equal(s.bankA.deposits,-1000);
  assert.equal(s.bankB.reserves,1000);
  assert.equal(s.bankB.deposits,1000);
  assert.equal(s.bankA.loans,0);
  assert.ok(isBalanced(s.bankA)&&isBalanced(s.bankB));
});

test("same-bank principal repayment reduces loan asset and deposit liability equally",()=>{
  const s=calculateBalanceScenario("principal_repayment",1000);
  assert.equal(s.bankA.loans,-1000);
  assert.equal(s.bankA.deposits,-1000);
  assert.equal(s.bankB.deposits,0);
  assert.ok(isBalanced(s.bankA)&&isBalanced(s.bankB));
});

test("simulator sanitises invalid and excessive amounts",()=>{
  assert.equal(calculateBalanceScenario("loan_creation",NaN).amount,1);
  assert.equal(calculateBalanceScenario("loan_creation",-900).amount,1);
  assert.equal(calculateBalanceScenario("loan_creation",1e12).amount,1000000);
  assert.equal(calculateBalanceScenario("principal_repayment",40.7).amount,41);
});
