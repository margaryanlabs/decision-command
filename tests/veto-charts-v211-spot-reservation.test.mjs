import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { admitSpotLimitOrder, DEFAULT_LIVE_RISK_CAPS } from "../src/domain/veto-charts-live-policy.ts";

const now = 1_800_000_000_000;
const order = {
  venue: "binance", mode: "testnet", symbol: "BTCUSDT", side: "BUY",
  quantity: "0.33333333", limitPrice: "15.00000016", clientOrderId: "veto_exact0001",
  decisionId: "69a4a9fd-94fa-4a92-8961-75ea3f503613",
};
const quote = { symbol: "BTCUSDT", bid: 15, ask: 15.00000016, observedAt: now };

test("exact notional crosses the RPC as a decimal string", () => {
  const result = admitSpotLimitOrder(order, quote, now);
  assert.equal(result.ok, true);
  assert.equal(result.notionalDecimal, "5.0000000033333328");
  assert.equal(typeof result.notionalUsdt, "number"); // existing preview contract
  const server = readFileSync(new URL("../src/lib/veto-charts-live-execution.server.ts", import.meta.url), "utf8");
  assert.match(server, /p_notional_usdt:notionalDecimal/);
});

test("limits apply to the exact product before any ledger rounding", () => {
  assert.deepEqual(admitSpotLimitOrder({ ...order, limitPrice: "15.00000014" }, quote, now),
    { ok: false, code: "ORDER_NOTIONAL_OUTSIDE_LIMIT" });
  const caps = { ...DEFAULT_LIVE_RISK_CAPS, maxOrderUsdt: 5 };
  assert.deepEqual(admitSpotLimitOrder(order, quote, now, caps),
    { ok: false, code: "ORDER_NOTIONAL_OUTSIDE_LIMIT" });
  const boundary = admitSpotLimitOrder({ ...order, quantity: "0.25", limitPrice: "20" },
    { ...quote, bid: 19.99, ask: 20 }, now, caps);
  assert.equal(boundary.notionalDecimal, "5");
});

test("undefined or excessive quote timing cannot bypass freshness", () => {
  for (const maxQuoteAgeMs of [NaN, Infinity, 0, -1, 3.2]) {
    assert.deepEqual(admitSpotLimitOrder(order, quote, now, { ...DEFAULT_LIVE_RISK_CAPS, maxQuoteAgeMs }),
      { ok: false, code: "RISK_LIMITS_NOT_CONFIGURED" });
  }
});
