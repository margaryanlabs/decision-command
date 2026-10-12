import assert from "node:assert/strict";
import test from "node:test";
import { parseServerPaperPortfolio, serverPaperCreateAllowed } from "../src/domain/server-paper-portfolio.ts";

const valid = () => ({
  paper_portfolio_id: "88888888-8888-4888-8888-888888888888",
  name: "Paper Portfolio",
  starting_equity_usd: "1000.000",
  cash_usd: "945.120",
  realized_pnl_usd: "-55.77",
  fees_usd: "1.2",
  funding_usd: "0",
  status: "ACTIVE",
  source_class: "PAPER_SIMULATED",
  capital_authority: "PAPER_ONLY",
  observed_equity_eligible: false,
  grants_execution_authority: false,
  eligible_for_proof_edge: false,
  created_at: "2026-10-12T11:16:00.000Z",
  updated_at: "2026-10-12T11:17:00.000Z",
});
test("zero owner-scoped rows is an empty server account, not an invented balance", () => {
  assert.equal(parseServerPaperPortfolio([]), null);
  assert.equal(serverPaperCreateAllowed("EMPTY", null), true);
  assert.equal(serverPaperCreateAllowed("ERROR", null), false);
  assert.equal(serverPaperCreateAllowed("AUTH_REQUIRED", null), false);
});
test("valid paper-account numbers and immutable authority flags are preserved", () => {
  const a = parseServerPaperPortfolio([valid()]);
  assert.equal(a.cash_usd, 945.12);
  assert.equal(a.realized_pnl_usd, -55.77);
  assert.equal(a.source_class, "PAPER_SIMULATED");
  assert.equal(a.grants_execution_authority, false);
  assert.equal(serverPaperCreateAllowed("ACTIVE", a), false);
});
test("unauthorized execution, observed-equity and proof flags always fail closed", () => {
  for (const key of ["grants_execution_authority", "observed_equity_eligible", "eligible_for_proof_edge"]) {
    assert.throws(() => parseServerPaperPortfolio([{ ...valid(), [key]: true }]), /INVALID_SERVER_PAPER_AUTHORITY/);
  }
  assert.throws(() => parseServerPaperPortfolio([{ ...valid(), capital_authority: "LIVE" }]));
  assert.throws(() => parseServerPaperPortfolio([{ ...valid(), source_class: "REAL_ACCOUNT" }]));
});
test("corrupt and non-singleton response is rejected", () => {
  for (const x of [null, {}, [valid(), valid()], [{...valid(), paper_portfolio_id: "not-uuid"}], [{...valid(), fees_usd: "-5"}], [{...valid(), cash_usd: "Infinity"}], [{...valid(), cash_usd: ""}], [{...valid(), updated_at: "not-time"}]]) {
    assert.throws(() => parseServerPaperPortfolio(x));
  }
});
