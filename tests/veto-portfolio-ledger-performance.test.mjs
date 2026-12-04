import assert from "node:assert/strict";
import test from "node:test";
import {
  LEDGER_HEADER, convertLedgerToPerformance, summarizePortfolioLedger,
} from "../src/domain/veto-portfolio-ledger.ts";
import { summarizePortfolioPerformance } from "../src/domain/veto-portfolio-performance.ts";

const aapl = "equity:XNAS:AAPL";
function convert(...rows) {
  const ledger = summarizePortfolioLedger([LEDGER_HEADER, ...rows].join("\n"), "USD", [
    { id: aapl, currency: "USD" },
  ]);
  return convertLedgerToPerformance(ledger.valuations);
}

test("closing marks turn purchases, fees and dividends into portfolio performance, with funding tracked separately", () => {
  const result = convert(
    "2025-01-01,DEPOSIT,,1000,,,USD,1",
    `2025-01-01,BUY,${aapl},5,100,,USD,1`,
    `2025-01-01,MARK,${aapl},,100,,USD,1`,
    "2025-01-02,DEPOSIT,,400,,,USD,1",
    `2025-01-02,DIVIDEND,${aapl},10,,,USD,1`,
    "2025-01-02,FEE,,2,,,USD,1",
    `2025-01-02,MARK,${aapl},,110,,USD,1`,
    `2025-01-03,SELL,${aapl},5,108,2,USD,1`,
    "2025-01-03,WITHDRAWAL,,100,,,USD,1",
  );
  assert.deepEqual(result, {
    status: "ready", omittedDates: 0,
    csv: "date,value,external_flow\n2025-01-01,1000,0\n2025-01-02,1458,400\n2025-01-03,1346,-100",
  });
  const performance = summarizePortfolioPerformance(result.csv);
  assert.equal(performance.netFlows, 300);
  assert.equal(performance.netPerformance, 46);
  assert.ok(Math.abs(performance.timeWeightedReturn - (1.058 * (1446 / 1458) - 1)) < 1e-12);
});

test("omits missing closing marks on dates without external flows and rejects missing marks on funding dates", () => {
  const opening = [
    "2025-01-01,DEPOSIT,,1000,,,USD,1",
    `2025-01-01,BUY,${aapl},5,100,,USD,1`,
    `2025-01-01,MARK,${aapl},,100,,USD,1`,
  ];
  const close = `2025-01-03,MARK,${aapl},,105,,USD,1`;
  assert.deepEqual(convert(...opening, "2025-01-02,FEE,,5,,,USD,1", close), {
    status: "ready", omittedDates: 1,
    csv: "date,value,external_flow\n2025-01-01,1000,0\n2025-01-03,1020,0",
  });
  assert.deepEqual(convert(...opening, "2025-01-02,DEPOSIT,,100,,,USD,1",
    "2025-01-02,WITHDRAWAL,,100,,,USD,1", close),
    { status: "missing-cash-flow-valuation", date: "2025-01-02" });
});

test("cash-only valuations preserve signed flows and base-currency precision", () => {
  const result = convert("2025-01-01,DEPOSIT,,100.00000001,,,EUR,1.1",
    "2025-01-02,DEPOSIT,,10,,,USD,1", "2025-01-03,WITHDRAWAL,,1.23456789,,,USD,1");
  assert.equal(result.csv, "date,value,external_flow\n2025-01-01,110.00000001,0\n2025-01-02,120.00000001,10\n2025-01-03,118.76543212,-1.23456789");
  const performance = summarizePortfolioPerformance(result.csv);
  assert.ok(Math.abs(performance.timeWeightedReturn) < 1e-12);
  assert.ok(Math.abs(performance.moneyWeightedReturn) < 1e-12);
});

test("reports cases requiring additional valuations or a different cash flow timing convention", () => {
  assert.deepEqual(convert("2025-01-01,DEPOSIT,,100,,,USD,1"), { status: "insufficient-valuations" });
  assert.deepEqual(convert(
    "2025-01-01,DEPOSIT,,10,,,USD,1",
    "2025-01-02,DEPOSIT,,100,,,USD,1",
    `2025-01-02,BUY,${aapl},1,100,,USD,1`,
    `2025-01-02,MARK,${aapl},,1,,USD,1`,
  ), { status: "unsupported-valuation", date: "2025-01-02" });
});
