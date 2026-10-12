import test from "node:test";
import assert from "node:assert/strict";
import { parsePaperServerActivity } from "../src/domain/server-paper-activity.ts";

const id = "88888888-8888-4888-8888-888888888888";
const uuid = "77777777-7777-4777-8777-777777777777";
const date = "2026-10-12T12:00:00+00:00";
const payload = () => ({
  portfolio_id: id, read_at: date,
  intents: [{
    intent_id: uuid, symbol: "BTC", side: "BUY", mode: "ALGORITHMIC_PAPER",
    gate_decision: "ALLOW", execution_state: "FILLED",
    requested_notional_usd: "100.00", approved_notional_usd: "95.50",
    created_at: date, source_admission_event_ts: null,
  }],
  fills: [{
    fill_id: uuid, intent_id: uuid, symbol: "BTC", side: "BUY", venue: "BYBIT",
    filled_at: date, fill_price: "100.2", filled_quantity: "0.5",
    filled_notional_usd: "50.1", modeled_execution_cost_bps: "10.5",
    realized_pnl_delta_usd: "0", modeled_transaction_cost_usd: "0.05",
  }],
  positions: [{
    paper_position_id: uuid, symbol: "BTC", side: "LONG", size_base: "0.5",
    notional_usd: "50.1", entry_price: "100.2", mark_price: null,
    unrealized_pnl_usd: "-0.22", leverage: "1", updated_at: date,
  }],
});
test("empty server activity is a confirmed zero count, never simulated fills", () => {
  const p = parsePaperServerActivity({ portfolio_id: id, read_at: date, intents: [], fills: [], positions: [] }, id);
  assert.equal(p.fills.length, 0);
  assert.equal(p.positions.length, 0);
});
test("accepted owner history preserves modeled fees and negative realized PnL", () => {
  const p = parsePaperServerActivity(payload(), id);
  assert.equal(p.fills[0].fill_price, 100.2);
  assert.equal(p.fills[0].modeled_transaction_cost_usd, 0.05);
  assert.equal(p.positions[0].unrealized_pnl_usd, -0.22);
  assert.equal(p.fills.length, 1);
  assert.equal(p.intents.length, 1);
});
test("foreign-owner or wrong account history is rejected rather than displayed", () => {
  assert.throws(() => parsePaperServerActivity({ ...payload(), portfolio_id: uuid }, id), /OWNER_SCOPE/);
  assert.throws(() => parsePaperServerActivity(payload(), "not-a-uuid"), /OWNER_SCOPE/);
});
test("untrusted numbers, timestamps and unbounded payloads fail closed", () => {
  const p = payload();
  for (const update of [
    { ...p, fills: [{...p.fills[0], fill_price: "Infinity"}] },
    { ...p, fills: [{...p.fills[0], modeled_transaction_cost_usd: "-9"}] },
    { ...p, positions: [{...p.positions[0], unrealized_pnl_usd: "NaN"}] },
    { ...p, intents: Array.from({length:101},()=>p.intents[0]) },
    { ...p, read_at: "2026-10-12" },
    { ...p, fills: null },
  ]) {
    assert.throws(() => parsePaperServerActivity(update,id));
  }
});
