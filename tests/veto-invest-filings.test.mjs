import "./veto-sec-issuer-directory.test.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { annualStatements } from "../src/domain/veto-invest-filings.ts";

const cik = 320193;
const fact = (val, over = {}) => ({
  start: "2024-09-29", end: "2025-09-27", val, accn: "0000320193-25-000079",
  filed: "2025-10-30", form: "10-K", ...over,
});
const metric = (entries, units = "USD") => ({ units: { [units]: entries } });
const payload = (parts = {}) => ({ cik, facts: { "us-gaap": {
  RevenueFromContractWithCustomerExcludingAssessedTax: metric([fact(100)]),
  NetCashProvidedByUsedInOperatingActivities: metric([fact(40)]),
  PaymentsToAcquirePropertyPlantAndEquipment: metric([fact(10)]),
  ...parts,
} } });

test("annual data joins strictly by fiscal period, accession and unit", () => {
  const document = payload({
    NetIncomeLoss: metric([fact(27, { accn: "0000320193-25-000080" })]),
    EarningsPerShareDiluted: metric([fact(2)], "USD/shares"),
    Assets: metric([{ ...fact(140), start: undefined }]),
  });
  const [statement] = annualStatements(document, cik, "2025-10-30");
  assert.equal(statement.values.netIncome, null);
  assert.equal(statement.values.revenue, 100);
  assert.equal(statement.values.assets, 140);
  assert.equal(statement.values.dilutedEps, 2);
  assert.equal(statement.freeCashFlow, 30);
  assert.match(statement.filingUrl, /0000320193-25-000079-index\.htm$/);
});

test("filing cutoff prevents lookahead and later revisions never borrow stale components", () => {
  const restatement = { accn: "0000320193-25-000090", form: "10-K/A", filed: "2025-11-07" };
  const document = payload({
    RevenueFromContractWithCustomerExcludingAssessedTax: metric([fact(100), fact(110, restatement)]),
    EarningsPerShareDiluted: metric([fact(2)], "USD"),
  });
  const [asFiled] = annualStatements(document, cik, "2025-10-31");
  const [amended] = annualStatements(document, cik, "2025-11-07");
  assert.equal(asFiled.values.revenue, 100);
  assert.equal(asFiled.values.dilutedEps, null);
  assert.equal(amended.values.revenue, 110);
  assert.equal(amended.values.operatingCashFlow, null);
  assert.equal(amended.freeCashFlow, null);
});

test("quarterly, invalid date, contradictory values and issuer mismatch fail safely", () => {
  const document = payload({
    NetIncomeLoss: metric([fact(13), fact(14), fact(40, { start: "2025-07-01" })]),
    Assets: metric([{ ...fact(5), start: undefined, end: "2025-02-30" }]),
  });
  const [statement] = annualStatements(document, cik, "2025-11-01");
  assert.equal(statement.values.netIncome, null);
  assert.equal(statement.values.assets, null);
  assert.throws(() => annualStatements(document, 1045810, "2025-11-01"), /FILING_IDENTITY_UNVERIFIED/);
});
