import assert from "node:assert/strict";
import test from "node:test";
import { discountedCashFlow, reverseDcfGrowth } from "../src/domain/veto-invest-dcf.ts";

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
