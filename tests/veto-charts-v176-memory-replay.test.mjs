import assert from "node:assert/strict";
import test from "node:test";
import { validDecisionReplay } from "../src/domain/veto-charts-v176-memory-replay.ts";

const close = Date.parse("2026-11-20T08:00:00Z");
const issuer = close + 70_000;
const decision = {
  anchor_id: "receipt-1",
  reference_closed_at_ms: close,
  issuer_at_ms: issuer,
  recorded_at: "2026-11-20T08:01:11+00:00",
};
const mark = {
  anchor_id: decision.anchor_id,
  subsequent_closed_bars: 1,
  source_closed_at_ms: close + 14_400_000,
  observed_at: "2026-11-20T12:03:00Z",
};

test("a recorded decision may precede every market follow-up", () => {
  assert.equal(validDecisionReplay([decision], []), true);
  assert.equal(validDecisionReplay([decision], [mark]), true);
});

test("rejects reference candles and registration clocks outside the evidence window", () => {
  for (const change of [
    {reference_closed_at_ms: close + 14_400_000},
    {reference_closed_at_ms: close - 1},
    {recorded_at: "2026-11-20T08:06:00Z"},
    {recorded_at: "2026-11-20T08:01:11"},
    {issuer_at_ms: Number.MAX_SAFE_INTEGER},
  ]) {
    assert.equal(validDecisionReplay([{...decision, ...change}], []), false);
  }
});

test("rejects marks that mismatch the anchor, exact horizon or observed chronology", () => {
  for (const change of [
    {anchor_id: "unrelated"},
    {subsequent_closed_bars: 2, source_closed_at_ms: close + 28_800_000},
    {source_closed_at_ms: close + 100_000},
    {observed_at: "2026-11-20T11:59:59Z"},
  ]) {
    assert.equal(validDecisionReplay([decision], [{...mark, ...change}]), false);
  }
  const issueOnMark = {...decision, issuer_at_ms: mark.source_closed_at_ms, recorded_at: "2026-11-20T12:00:00Z"};
  assert.equal(validDecisionReplay([issueOnMark], [mark]), false);
});

test("rejects duplicate decisions and duplicate horizons", () => {
  assert.equal(validDecisionReplay([decision, decision], []), false);
  assert.equal(validDecisionReplay([decision], [mark, mark]), false);
});
