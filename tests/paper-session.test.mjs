import test from "node:test";
import assert from "node:assert/strict";
import {
  beginPaperSession, executePaperFill, paperMarkedEquity,
  readPaperSession, PAPER_MAX_EVENTS, PAPER_FEE_BPS, PAPER_SLIPPAGE_BPS,
} from "../src/domain/paper-session.ts";

const now = Date.parse("2026-10-12T11:20:00.000Z");
const mark = (price = 100, observed = now - 1000, symbol = "BTC", source = "HYPERLIQUID") => ({
  symbol, price, change24h: 0, volume24h: 0, openInterest: 0,
  fundingRate: 0, volatilityScore: 0, liquidityScore: 0,
  momentumScore: 0, smartMoneyScore: 0, opportunityScore: 0,
  provenance: {
    source, observedAt: observed, priceObservedAt: observed,
    observed: ["mid_price"], derived: [],
  },
});

test("paper starts with real allowed virtual balance and no synthetic executions", () => {
  const s = beginPaperSession("BTC", 1000, now - 30_000);
  assert.equal(s.initialCashUsd, 1000);
  assert.equal(s.cashUsd, 1000);
  assert.deepEqual(s.fills, []);
  assert.equal(paperMarkedEquity(s, undefined, "OFFLINE", now), 1000);
  assert.throws(() => beginPaperSession("FAKE", 1000, now), /INVALID_PAPER_SESSION/);
  assert.throws(() => beginPaperSession("BTC", 12345, now), /INVALID_PAPER_SESSION/);
});

test("BUY charges adverse slippage and fee; CLOSE realizes net PnL without real orders", () => {
  const s = beginPaperSession("BTC", 1000, now - 30_000);
  const buy = executePaperFill(s, "BUY", 100, mark(), "LIVE", now);
  assert.equal(buy.ok, true);
  const b = buy.session;
  assert.equal(b.fills.length, 1);
  assert.equal(b.fills[0].action, "BUY");
  assert.equal(b.fills[0].provider, "HYPERLIQUID");
  assert.equal(b.fills[0].quoteObservedAt, new Date(now - 1000).toISOString());
  assert.equal(b.fills[0].modeledFillPrice, 100 * (1 + PAPER_SLIPPAGE_BPS / 1e4));
  assert.equal(b.fills[0].feeUsd, 100 * PAPER_FEE_BPS / 1e4);
  assert.ok(Math.abs(b.cashUsd - 899.9) < 1e-8);
  assert.ok(Math.abs(b.costBasisUsd - 100.1) < 1e-8);
  assert.equal(s.fills.length, 0); // append-only immutable result
  const close = executePaperFill(b, "CLOSE", null, mark(110, now + 7000), "LIVE", now + 8000);
  assert.equal(close.ok, true);
  const c = close.session;
  assert.equal(c.quantity, 0);
  assert.equal(c.costBasisUsd, 0);
  assert.equal(c.fills.length, 2);
  assert.equal(c.fills[1].action, "CLOSE");
  assert.ok(Math.abs(c.cashUsd - (1000 + c.realizedNetPnlUsd)) < 1e-7);
  assert.ok(Math.abs(c.totalFeesUsd - (c.fills[0].feeUsd + c.fills[1].feeUsd)) < 1e-8);
  assert.equal(paperMarkedEquity(c, undefined, "OFFLINE", now + 9000), c.cashUsd);
});

test("untrusted, cached, mismatched, future and aged quotes fail closed", () => {
  const s = beginPaperSession("BTC", 1000, now - 30_000);
  const cases = [
    [undefined, "LIVE"], [mark(), "CONNECTING"], [mark(), "OFFLINE"],
    [mark(100, now - 16_000), "LIVE"], [mark(100, now + 3000), "LIVE"],
    [mark(100, now - 1000, "ETH"), "LIVE"],
    [mark(100, now - 1000, "BTC", "DEMO"), "LIVE"],
  ];
  for (const [quote, connection] of cases) {
    const res = executePaperFill(s, "BUY", 50, quote, connection, now);
    assert.deepEqual(res, { ok: false, reason: "MARKET_QUOTE_NOT_FRESH" });
  }
});

test("exposure cap, invalid order, no short and event replay guard apply", () => {
  const s = beginPaperSession("BTC", 1000, now - 30_000);
  assert.equal(executePaperFill(s, "CLOSE", null, mark(), "LIVE", now).reason, "NO_OPEN_PAPER_POSITION");
  assert.equal(executePaperFill(s, "BUY", 260, mark(), "LIVE", now).reason, "PAPER_EXPOSURE_LIMIT");
  assert.equal(executePaperFill(s, "BUY", -5, mark(), "LIVE", now).reason, "INVALID_NOTIONAL");
  const b = executePaperFill(s, "BUY", 200, mark(), "LIVE", now).session;
  assert.equal(executePaperFill(b, "BUY", 100, mark(), "LIVE", now + 1000).reason, "PAPER_EXPOSURE_LIMIT");
  assert.equal(executePaperFill(b, "BUY", 1, mark(), "LIVE", now).reason, "INVALID_EVENT_ORDER");
  assert.equal(executePaperFill(b, "CLOSE", null, mark(), "LIVE", now).reason, "INVALID_EVENT_ORDER");
  assert.equal(paperMarkedEquity(b, mark(100, now - 30_000), "LIVE", now), null);
  assert.ok(paperMarkedEquity(b, mark(), "LIVE", now) > 0);
});

test("browser-tab restoration validates symbol, event order and bounded fill count", () => {
  const s = beginPaperSession("BTC", 1000, now - 30_000);
  const b = executePaperFill(s, "BUY", 100, mark(), "LIVE", now).session;
  assert.equal(readPaperSession(JSON.parse(JSON.stringify(b)), "BTC")?.fills.length, 1);
  assert.equal(readPaperSession(b, "SOL"), null);
  assert.equal(readPaperSession({ ...b, cashUsd: "1000" }, "BTC"), null);
  assert.equal(readPaperSession({ ...b, fills: Array.from({ length: PAPER_MAX_EVENTS + 1 }, () => b.fills[0]) }, "BTC"), null);
  assert.equal(readPaperSession({ ...b, fills: [b.fills[0], b.fills[0]] }, "BTC"), null);
});
