import "./veto-sec-issuer-directory.test.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { annualStatements, financialResearch, financialStatementRatios, extendedFinancialRatios } from "../src/domain/veto-invest-filings.ts";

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

const currentQuarter = {
  start: "2025-12-28", end: "2026-03-28", accn: "0000320193-26-000030",
  filed: "2026-04-30", form: "10-Q",
};
const currentYtd = { ...currentQuarter, start: "2025-09-28" };
const priorYtd = { ...currentQuarter, start: "2024-09-29", end: "2025-03-29" };
function interimDocument(overrides = {}) {
  return payload({
    RevenueFromContractWithCustomerExcludingAssessedTax: metric([
      fact(100), fact(30, currentQuarter), fact(60, currentYtd), fact(50, priorYtd),
    ]),
    NetCashProvidedByUsedInOperatingActivities: metric([fact(40), fact(25, currentYtd), fact(20, priorYtd)]),
    PaymentsToAcquirePropertyPlantAndEquipment: metric([fact(10), fact(6, currentYtd), fact(4, priorYtd)]),
    EarningsPerShareDiluted: metric([fact(2), fact(.55, currentQuarter)], "USD/shares"),
    Assets: metric([fact(140, { ...currentQuarter, start: undefined })]),
    ...overrides,
  });
}

test("reported quarters keep direct interim facts separate from year-to-date cash flows", () => {
  const { statements, quarters } = financialResearch(interimDocument(), cik, "2026-05-01");
  assert.equal(statements[0].values.revenue, 100);
  assert.deepEqual(quarters.map(({ start, end }) => [start, end]), [["2025-12-28", "2026-03-28"]]);
  assert.equal(quarters[0].values.revenue, 30);
  assert.equal(quarters[0].values.assets, 140);
  assert.equal(quarters[0].values.dilutedEps, .55);
  assert.equal(quarters[0].values.operatingCashFlow, null);
  assert.equal(quarters[0].freeCashFlow, null);
});

test("trailing flows use the same interim filing for both comparative windows", () => {
  const { trailing } = financialResearch(interimDocument(), cik, "2026-05-01");
  assert.equal(trailing.method, "annual-plus-comparative-ytd");
  assert.deepEqual([trailing.start, trailing.end], ["2025-03-30", "2026-03-28"]);
  assert.equal(trailing.values.revenue, 110);
  assert.equal(trailing.values.operatingCashFlow, 45);
  assert.equal(trailing.freeCashFlow, 33);
  assert.equal(trailing.values.assets, 140);
  assert.equal(trailing.values.dilutedEps, null);
  assert.match(trailing.filingUrl, /0000320193-26-000030-index\.htm$/);
  assert.match(trailing.annual.filingUrl, /0000320193-25-000079-index\.htm$/);
  const asOfMarch = financialResearch(interimDocument(), cik, "2026-03-31");
  assert.equal(asOfMarch.quarters.length, 0);
  assert.equal(asOfMarch.trailing.method, "fiscal-year");
});

test("withholds trailing values for conflicting tags and absent comparable periods", () => {
  const crossFiling = { ...priorYtd, accn: "0000320193-26-000031" };
  const differentCash = interimDocument({
    NetCashProvidedByUsedInOperatingActivities: metric([fact(40), fact(25, currentYtd), fact(20, crossFiling)]),
  });
  assert.equal(financialResearch(differentCash, cik, "2026-05-01").trailing.freeCashFlow, null);
  const wrongPeriod = interimDocument({
    RevenueFromContractWithCustomerExcludingAssessedTax: metric([
      fact(100), fact(30, currentQuarter), fact(60, currentYtd), fact(50, crossFiling),
    ]),
  });
  assert.equal(financialResearch(wrongPeriod, cik, "2026-05-01").trailing, null);
  const differentTag = interimDocument({
    RevenueFromContractWithCustomerExcludingAssessedTax: metric([
      fact(100), fact(30, currentQuarter), fact(60, currentYtd),
    ]),
    Revenues: metric([fact(50, priorYtd)]),
  });
  assert.equal(financialResearch(differentTag, cik, "2026-05-01").trailing, null);
});

test("ratios use paired values and revenue compares only periods reported in the same SEC filing", () => {
  const prior = {start: "2023-10-01", end: "2024-09-28"};
  const document = payload({
    RevenueFromContractWithCustomerExcludingAssessedTax: metric([
      fact(120), fact(100, prior), fact(10, {...prior, accn: "0000320193-25-000001"}),
      fact(110, {...prior, accn: "0000320193-25-000090", filed: "2025-12-01", form: "10-K/A"}),
    ]),
    OperatingIncomeLoss: metric([fact(30)]),
    Assets: metric([fact(300, {start: undefined})]),
    CashAndCashEquivalentsAtCarryingValue: metric([fact(60, {start: undefined})]),
  });
  const [reported] = annualStatements(document, cik, "2025-10-30");
  assert.equal(reported.comparableRevenue.end, prior.end);
  assert.ok(Math.abs(reported.comparableRevenue.change - .2) < 1e-12);
  assert.deepEqual(financialStatementRatios(reported), {
    operatingMargin: .25, netMargin: null, freeCashFlowMargin: .25,
    cashToAssets: .2, liabilitiesToAssets: null,
  });
  document.facts["us-gaap"].RevenueFromContractWithCustomerExcludingAssessedTax.units.USD.push(fact(101, prior));
  const [conflict] = annualStatements(document, cik, "2025-10-30");
  assert.equal(conflict.comparableRevenue, null);
});

test("extended facts join the same period, accession and unit; ratios preserve negative equity",()=>{
  const balance={start:undefined};
  const [report]=annualStatements(payload({
    GrossProfit:metric([fact(45)]),
    StockholdersEquity:metric([fact(-25,balance)]),
    Assets:metric([fact(200,balance)]),
    AssetsCurrent:metric([fact(60,balance)]),
    LiabilitiesCurrent:metric([fact(30,balance)]),
    PaymentsOfDividendsCommonStock:metric([fact(7)]),
    PaymentsForRepurchaseOfCommonStock:metric([fact(15)]),
  }),cik,"2025-11-01");
  assert.equal(report.values.dividendsPaid,7);
  assert.equal(report.values.repurchases,15);
  assert.deepEqual(extendedFinancialRatios(report),{grossMargin:.45,currentRatio:2,equityToAssets:-.125});
});
test("extended values reject mixed filing identities and invalid denominators",()=>{
  const [report]=annualStatements(payload({
    GrossProfit:metric([fact(40),fact(41)]),
    StockholdersEquity:metric([fact(20,{start:undefined,accn:"0000320193-25-000080"})]),
    AssetsCurrent:metric([fact(50,{start:undefined})]),
    LiabilitiesCurrent:metric([fact(0,{start:undefined})]),
    PaymentsOfDividendsCommonStock:metric([fact(7)],"EUR"),
  }),cik,"2025-11-01");
  assert.equal(report.values.dividendsPaid,null);
  assert.deepEqual(extendedFinancialRatios(report),{grossMargin:null,currentRatio:null,equityToAssets:null});
});
test("trailing dividends and gross profit use matched year-to-date comparisons",()=>{
  const {trailing}=financialResearch(interimDocument({
    PaymentsOfDividendsCommonStock:metric([fact(10),fact(6,currentYtd),fact(4,priorYtd)]),
    GrossProfit:metric([fact(40),fact(25,currentYtd),fact(20,priorYtd)]),
    AssetsCurrent:metric([fact(60,{...currentQuarter,start:undefined})]),
    PaymentsForRepurchaseOfCommonStock:metric([fact(20),fact(8,currentYtd)]),
  }),cik,"2026-05-01");
  assert.equal(trailing.values.dividendsPaid,12);
  assert.equal(trailing.values.grossProfit,45);
  assert.equal(trailing.values.currentAssets,60);
  assert.equal(trailing.values.repurchases,null);
});
