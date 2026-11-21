import test from "node:test";
import assert from "node:assert/strict";
import { paperChangesSince } from "../src/domain/veto-paper-changes.ts";
import { parseVerifiedPrivatePaperPulse } from "../src/domain/veto-charts-v129-paper-dock.ts";

const hour = 3_600_000;
const origin = Date.parse("2026-11-21T00:00:00Z");
const at = offset => new Date(origin + offset * hour).toISOString();
const tick = (slot, decision, observed, recorded = observed) => ({
  slot, decision, observed_at: at(observed), recorded_at: at(recorded),
  reason: "Test observation", market_price: 100, equity_usd: 1000,
});
const fill = (id, action, observed, recorded = observed) => ({
  id, action, observed_at: at(observed), recorded_at: at(recorded),
  reason: "Test fill", market_price: 100, modeled_price: 100,
  notional_usd: 100, fee_usd: 0, pnl_usd: null,
});
const run = (ticks, fills = [], id = "private") => ({
  id, public_observer: false, symbol: "BTC", strategy: "MOMENTUM",
  status: "RUNNING", initial: 1000, equity: 1000, last_observed_at: at(1),
  last_decision: "WAIT", last_reason: "Test observation",
  created_at: at(-4), risk_mode: "guarded", cash: 1000, qty: 0, high_water: 1000,
  realized: 0, fees: 0, last_price: 100, ticks, fills,
});
const verify = raw => parseVerifiedPrivatePaperPulse({ mode: "FORWARD_PAPER", runs: raw }, false, true);

test("only confirmed changes in the requested window enter the feed", () => {
  const rows = verify([run([
    tick("d", "HOLD", 2), tick("a", "WAIT", -1), tick("b", "WAIT", 0), tick("c", "HOLD", 1),
    tick("late", "BUY", 0.5, 2.5), tick("future", "CLOSE", 4), tick("invalid", "WAIT", 3.5, 3),
  ])]);
  assert.deepEqual(paperChangesSince(rows, origin, origin + 3 * hour), [{
    kind: "decision", key: "private/decision/c", from: "WAIT", to: "HOLD",
    runId: "private", symbol: "BTC", strategy: "MOMENTUM", recordedAt: origin + hour,
  }]);
  assert.deepEqual(paperChangesSince(rows, origin + hour, origin + 3 * hour), []);
  assert.deepEqual(paperChangesSince(rows, origin + 3 * hour, origin), []);
});

test("recorded fills take precedence over a matching transition in the same run", () => {
  const rows = verify([
    run([tick("a", "WAIT", 0), tick("b", "BUY", 1)], [fill("a-fill", "BUY", 1, 2)]),
    run([tick("a", "WAIT", 0), tick("b", "BUY", 1)], [], "other"),
  ]);
  const changes = paperChangesSince(rows, origin, origin + 3 * hour);
  assert.deepEqual(changes.map(event => [event.runId, event.kind]), [["private", "fill"], ["other", "decision"]]);
  const beforeFill = paperChangesSince(rows, origin, origin + 1.5 * hour);
  assert.equal(beforeFill.filter(event => event.kind === "decision").length, 2);
});

test("the first available tick establishes a baseline and public or malformed rows are rejected", () => {
  const first = run([tick("first", "WAIT", 1)]);
  assert.deepEqual(paperChangesSince(verify([first]), origin, origin + 2 * hour), []);
  assert.throws(() => verify([{ ...first, public_observer: true }]), /PAPER_UNVERIFIED_DASHBOARD/);
  assert.throws(() => verify([{ ...first, ticks: [{ ...first.ticks[0], recorded_at: null }] }]), /PAPER_UNVERIFIED_DASHBOARD/);
});
