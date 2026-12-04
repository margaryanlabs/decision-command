import assert from "node:assert/strict";
import test from "node:test";
import { dcfMarginToTarget, dcfSensitivity, discountedCashFlow, reverseDcfGrowth } from "../src/domain/veto-invest-dcf.ts";

const a = { baseFcff: 100, growth: 0, discount: .1, terminalGrowth: 0, years: 5, netDebt: 70 };
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, [actual, expected].join(" vs "));

test("a constant perpetuity yields the known enterprise value and net debt bridge", () => {
  const result = discountedCashFlow(a);
  near(result.enterpriseValue, 1000);
  near(result.equityValue, 930);
  near(result.presentValueOfCashFlows + result.presentValueOfTerminal, result.enterpriseValue);
});

test("reverse DCF recovers an independent forecast growth value", () => {
  const input = { ...a, growth: .137 };
  const target = discountedCashFlow(input).enterpriseValue;
  near(reverseDcfGrowth(a, target), .137);
  assert.ok(discountedCashFlow({ ...a, discount:.15 }).enterpriseValue < 1000);
});

test("invalid valuations and out-of-range implied growth are unavailable", () => {
  assert.equal(discountedCashFlow({ ...a, terminalGrowth:a.discount }), null);
  assert.equal(discountedCashFlow({ ...a, baseFcff:0 }), null);
  assert.equal(discountedCashFlow({ ...a, years:5.5 }), null);
  assert.equal(discountedCashFlow({ ...a, discount:Infinity }), null);
  assert.equal(reverseDcfGrowth(a, 1e12), null);
});

test("the sensitivity center reproduces DCF and the rows show discount and terminal growth effects", () => {
  const grid = dcfSensitivity(a, .01);
  assert.deepEqual(grid.terminalGrowthRates, [-.01, 0, .01]);
  assert.deepEqual(grid.rows.map(row => row.discount), [.09, .1, .11]);
  near(grid.rows[1].values[1], 1000);
  assert.ok(grid.rows[0].values[1] > grid.rows[1].values[1]);
  assert.ok(grid.rows[1].values[2] > grid.rows[1].values[1]);
  const conditional = dcfSensitivity({ ...a, discount: .03, terminalGrowth: .02 }, .01);
  assert.equal(conditional.rows[1].values[2], null);
  assert.equal(dcfSensitivity(a, 0), null);
});

test("margin is measured against the user target in enterprise value terms", () => {
  const value = discountedCashFlow(a);
  near(dcfMarginToTarget(value, 800), .2);
  near(dcfMarginToTarget(value, 1200), -.2);
  assert.equal(dcfMarginToTarget(value, 0), null);
  assert.equal(dcfMarginToTarget(null, 800), null);
});
