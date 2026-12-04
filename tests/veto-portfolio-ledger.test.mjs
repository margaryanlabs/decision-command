import assert from "node:assert/strict";
import test from "node:test";
import { LEDGER_HEADER, summarizePortfolioLedger, LedgerError } from "../src/domain/veto-portfolio-ledger.ts";
const SYMBOL = "equity:XNAS:AAPL";
const ETF = "etf:ARCX:SPY";
const catalog = [{id:SYMBOL,currency:"USD"},{id:ETF,currency:"USD"}];
const csv = (...rows) => [LEDGER_HEADER,...rows].join("\n");
const calculate = (rows, base = "USD") => summarizePortfolioLedger(csv(...rows),base,catalog);
const deposit = "2025-01-01,DEPOSIT,,1000,,,USD,1";
const buy = "2025-01-02,BUY,"+SYMBOL+",2,100,2,USD,1";
const mark = "2025-01-05,MARK,"+SYMBOL+",,80,,USD,1";

test("book reconciles deposits, weighted-average cost, fees, application of split and period marks", () => {
  const result = calculate([
    deposit,
    buy,
    "2025-01-03,BUY,"+SYMBOL+",2,120,2,USD,1",
    "2025-01-04,SPLIT,"+SYMBOL+",2,,,,",
    "2025-01-05,SELL,"+SYMBOL+",2,75,1,USD,1",
    "2025-01-05,DIVIDEND,"+SYMBOL+",10,,2,USD,1",
    "2025-01-05,FEE,,5,,,USD,1",
    mark,
  ]);
  assert.deepEqual(result.positions,[{id:SYMBOL,quantity:6,costBasis:333,marketValue:480,unrealized:147,markDate:"2025-01-05"}]);
  assert.equal(result.cash,708);
  assert.equal(result.realized,38);
  assert.equal(result.dividends,8);
  assert.equal(result.expenses,5);
  assert.equal(result.netAssetValue,1188);
  assert.equal(result.netAssetValue-result.contributions,result.realized+result.unrealized+result.dividends-result.expenses);
  assert.equal(result.journal.find(event=>event.action==="SELL").realized,38);
});

test("converts source prices and fees using explicit per-event FX, independent of the mark FX", () => {
  const result = calculate([
    "2025-01-01,DEPOSIT,,1000,,,EUR,1",
    "2025-01-02,BUY,"+SYMBOL+",2,100,2,USD,0.9",
    "2025-01-03,MARK,"+SYMBOL+",,110,,USD,0.8",
  ],"EUR");
  assert.equal(result.cash,818.2);
  assert.equal(result.bookCost,181.8);
  assert.equal(result.marketValue,176);
  assert.equal(result.unrealized,-5.8);
  assert.equal(result.netAssetValue,994.2);
});

test("missing or stale marks withhold aggregate liquidation estimates", () => {
  const result = calculate([
    deposit,buy,mark,
    "2025-01-06,BUY,"+ETF+",1,50,,USD,1",
    "2025-01-06,MARK,"+ETF+",,55,,USD,1",
  ]);
  assert.equal(result.positions[0].markDate,"2025-01-05");
  assert.equal(result.positions[0].marketValue,null);
  assert.equal(result.positions[1].marketValue,55);
  assert.equal(result.missingMarks,1);
  assert.equal(result.netAssetValue,null);
  assert.equal(result.unrealized,null);
});

test("invalid imports reject overdrafts, overselling, unavailable listings and ambiguous ordering", () => {
  assert.throws(()=>calculate([buy]),error=>error instanceof LedgerError&&error.code==="INSUFFICIENT_CASH"&&error.row===2);
  assert.throws(()=>calculate([deposit,buy,"2025-01-02,SELL,"+SYMBOL+",3,100,,USD,1"]),/INSUFFICIENT_UNITS/);
  assert.throws(()=>calculate([deposit,buy.replace(SYMBOL,"index:cash:SPX")]),/UNKNOWN_INSTRUMENT/);
  assert.throws(()=>calculate([deposit,buy.replace("USD,1","EUR,1")]),/INVALID_CURRENCY/);
  assert.throws(()=>calculate([deposit,buy.replace("USD,1","USD,0.9")]),/INVALID_BASE_FX/);
  assert.throws(()=>calculate([buy,deposit]),/INSUFFICIENT_CASH/);
  assert.throws(()=>calculate([deposit,buy,deposit]),/INVALID_DATE_ORDER/);
});

test("decimal inventory reconciles and releasing the whole position leaves no residual", () => {
  const result = calculate([
    deposit,
    "2025-01-02,BUY,"+SYMBOL+",0.33333333,3.5,,USD,1",
    "2025-01-03,SELL,"+SYMBOL+",0.1,3.5,,USD,1",
    "2025-01-04,SELL,"+SYMBOL+",0.23333333,3.5,,USD,1",
  ]);
  assert.deepEqual(result.positions,[]);
  assert.equal(result.cash,1000);
  assert.equal(result.realized,0);
  assert.equal(result.bookCost,0);
});

test("a non-representable split and an unpriced event with an unexpected price fail clearly", () => {
  assert.throws(()=>calculate([deposit,"2025-01-02,BUY,"+SYMBOL+",0.00000001,3.5,,USD,1",
    "2025-01-03,SPLIT,"+SYMBOL+",0.5,,,,"]),/FRACTIONAL_SPLIT/);
  assert.throws(()=>calculate([deposit,buy,"2025-01-02,DIVIDEND,"+SYMBOL+",2,50,,USD,1"]),/UNEXPECTED_AMOUNT/);
});
