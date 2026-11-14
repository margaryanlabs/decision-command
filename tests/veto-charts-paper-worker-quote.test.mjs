import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import test from "node:test";
import { evaluatePaperHypothesis } from "../supabase/functions/veto-chart-paper-worker/strategy.ts";

const source = await readFile(new URL("../supabase/functions/veto-chart-paper-worker/index.ts", import.meta.url), "utf8");
const worker = stripTypeScriptTypes(source)
  .replace(/^import .*;$/gm, "");

async function invoke(book, startTime) {
  const calls = [];
  const db = {
    async rpc(name, payload) {
      if (name === "veto_chart_paper_scheduler_ok") return { data: true };
      if (name === "veto_chart_paper_worker_list") {
        return { data: [{ id: "model-agent", symbol: "BTC", strategy: "BASELINE_DCA" }] };
      }
      calls.push(payload);
      return { data: { state: "RECORDED", action: "BUY" } };
    },
  };
  const build = new Function("createClient", "Deno", "fetch", "evaluatePaperHypothesis", "Date", worker);
  let handler;
  const fakeDate = class extends Date { static now() { return startTime; } };
  const fetchQuote = async (_url, options) => {
    const { type } = JSON.parse(options.body);
    if (type === "candleSnapshot") return Response.json([]);
    assert.equal(type, "l2Book");
    return Response.json(book);
  };
  build(() => db, { env: { get: () => "" }, serve: value => { handler = value; } },
    fetchQuote, evaluatePaperHypothesis, fakeDate);
  const response = await handler(new Request("https://example.test", {
    method: "POST", headers: { "x-veto-paper-scheduler": "a".repeat(64) },
  }));
  return { status: response.status, calls };
}

const now = 1_800_000_000_000;
const level = (px, sz) => ({ px, sz });
const book = time => ({ coin: "BTC", time, levels: [[level("99", "5")], [level("101", "5")]] });

test("paper model submits timestamped Hyperliquid book midpoint without restamping it", async () => {
  const result = await invoke(book(now - 3000), now);
  assert.equal(result.status, 200);
  assert.equal(result.calls.length, 1);
  assert.equal(result.calls[0].p_price, 100);
  assert.equal(result.calls[0].p_at, new Date(now - 3000).toISOString());
  assert.match(result.calls[0].p_reason, /HL_L2_MID/);
});

test("missing, stale, future and wrong-asset books never reach the execution RPC", async () => {
  for (const input of [null, book(now - 20001), book(now + 1), { ...book(now), coin: "ETH" }]) {
    const result = await invoke(input, now);
    assert.equal(result.status, 503);
    assert.deepEqual(result.calls, []);
  }
});
