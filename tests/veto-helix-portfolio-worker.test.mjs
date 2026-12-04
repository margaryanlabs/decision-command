import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

const src = await readFile(new URL("../supabase/functions/veto-helix-paper-worker/index.ts", import.meta.url), "utf8");
const marker = "const HELIX_FUNDING_LEDGER_VERIFIED=false as const;";
assert.ok(src.includes(marker));
const run = {
  runId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  ownerId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  symbol: "BTC", status: "RUNNING", sequence: 7, lastTickAt: 10,
  initialUsd: 10000, balanceUsd: 10000, source: "BINANCE_USDM_CAPTURED_BOOK", open: null,
};
const quote = { at: 30000, sourceAt: 29999 };

async function simulate({ fundingGate, rejection, waitResponse = { data: { state: "RECORDED" }, error: null } }) {
  let handler;
  const journal = [];
  // The funding gate can be varied only in this isolated in-memory fixture.
  const compiler = ts.transpileModule(fundingGate ? src.replace(marker, marker.replace("false", "true")) : src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    reportDiagnostics: true,
  });
  assert.equal(compiler.diagnostics.length, 0);
  const db = {
    rpc(name, data) {
      if (name === "vc_helix_paper_worker_list") return { data: [run], error: null };
      assert.equal(name, "vc_helix_paper_commit");
      journal.push(data);
      return data.p_event.action === "OPEN" ? { data: null, error: rejection } : waitResponse;
    },
    from(table) {
      assert.equal(table, "vc_helix_paper_risk_snapshots");
      return { select: () => ({ eq: () => ({ maybeSingle: () => ({ data: { risk: true }, error: null }) }) }) };
    },
  };
  const imports = {
    "npm:@supabase/supabase-js@2.111.0": { createClient: () => db },
    "veto-helix-binance-feed.ts": { captureBinanceHelixSnapshot: async () => ({
      frame: { daily: [], fourHour: [], book: {}, costs: { fundingStressProxyBps: 0 } }, quote,
    }) },
    "veto-helix-funding-feed.ts": {},
    "veto-helix-funding-staging.ts": {},
    "veto-helix-runtime-risk.ts": { parseHelixBoundRisk: (value) => value },
    "veto-helix-research.ts": { evaluateHelixResearch: () => ({ state: "CANDIDATE_LONG", evidenceTime: 20000 }) },
    "veto-helix-paper-simulator.ts": { advanceHelixPaper: (run, quote, verdict) => ({
      state: "RECORDED", action: verdict ? "OPEN" : "WAIT", reason: "fixture",
      next: { ...run, sequence: run.sequence + 1, lastTickAt: quote.at, open: verdict ? { quantity: 1 } : null },
      fill: verdict ? { kind: "OPEN" } : null, estimatedEquityUsd: 10000,
    }) },
  };
  const secret = "test-only-token".repeat(6);
  vm.runInNewContext(compiler.outputText, {
    exports: {}, Request, Response, TextEncoder, crypto,
    require: (key) => imports[imports[key] ? key : key.split("/").at(-1)],
    Deno: {
      serve: (fn) => { handler = fn; },
      env: { get: (key) => ({
        SUPABASE_URL: "https://gwkuwnjwlquolcnwlxug.supabase.co", HELIX_PAPER_ENABLED: "true",
        HELIX_PAPER_MODE: "PROSPECTIVE_PAPER", HELIX_PAPER_SCHEDULER_SECRET: secret,
        SUPABASE_SERVICE_ROLE_KEY: "fixture-only",
      })[key] },
    },
  });
  const response = await handler(new Request("https://example.invalid", {
    method: "POST", headers: { "x-veto-helix-scheduler": secret },
  }));
  return { status: response.status, body: await response.json(), journal };
}

test("Worker journals known portfolio vetoes without retrying ambiguous writes", async () => {
  const baseline = await simulate({ fundingGate: false });
  assert.deepEqual(baseline.journal.map((item) => item.p_event.action), ["WAIT"]);
  assert.equal(baseline.journal[0].p_event.reason, "FUNDING_LEDGER_NOT_READY");
  assert.equal(baseline.body.withheldForPortfolio, 0);
  for (const message of ["HELIX_PORTFOLIO_BUDGET_NOT_ENABLED", "HELIX_PORTFOLIO_BUDGET_EXCEEDED"]) {
    const verified = await simulate({ fundingGate: true, rejection: { code: "23514", message } });
    assert.equal(verified.status, 200);
    assert.equal(verified.body.withheldForPortfolio, 1);
    const [entry, wait] = verified.journal;
    assert.equal(entry.p_event.action, "OPEN");
    assert.equal(wait.p_event.action, "WAIT");
    assert.equal(wait.p_event.reason, message);
    assert.equal(wait.p_event.modeledFill, null);
    assert.equal(wait.p_next_state.open, null);
    for (const field of ["p_expected_sequence", "p_capture_at", "p_exchange_at", "p_source_sha256"]) {
      assert.equal(wait[field], entry[field]);
    }
  }
  const ambiguous = await simulate({ fundingGate: true, rejection: { code: "57014", message: "timeout" } });
  assert.equal(ambiguous.journal.length, 1);
  assert.equal(ambiguous.status, 503);
  const lostRace = await simulate({
    fundingGate: true,
    rejection: { code: "23514", message: "HELIX_PORTFOLIO_BUDGET_EXCEEDED" },
    waitResponse: { data: null, error: { code: "P0001", message: "HELIX_SEQUENCE_CONFLICT" } },
  });
  assert.equal(lostRace.journal.length, 2);
  assert.equal(lostRace.status, 503);
  assert.equal(lostRace.body.withheldForPortfolio, 0);
});
