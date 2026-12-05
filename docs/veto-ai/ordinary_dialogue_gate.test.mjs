import assert from "node:assert/strict";
import {test} from "node:test";
import {origin as mobileOrigin} from "../../mobile/scripts/api-preflight-contract.mjs";
import {runOrdinaryDialogueGate} from "./ordinary_dialogue_gate.mjs";

const jwt = (sub, signature) => "header." + Buffer.from(JSON.stringify({sub})).toString("base64url") + "." + signature;
const tokenA = jwt("fixture-a", "token-a"), tokenB = jwt("fixture-b", "token-b");
const ts = new Date("2026-12-02T12:00:00Z").toISOString();
const close = Date.parse(ts), id = "e".repeat(64);
const evidence = {tool: "market", payload: {
  state: "OBSERVED", context: {instrument: "BTCUSDT"}, evidence_id: id, observed_ms: close, available_ms: close,
  facts: {close: 100, range_low_24h: 99, range_high_24h: 101},
  candles: {version: "verified-candles-v1", evidence_id: id, observed_ms: close,
    bars: Array.from({length: 24}, (_, i) => [close - (24 - i) * 3600000, 100, 101, 99, 100, 1])},
}};
const reply = {version: "contextual-agent-v1", mode: "RULE_BASED", llm_calls_attempted: 0, decision: "WAIT",
  grants_execution_authority: false, quality_claim: "NOT_ESTABLISHED", answer: "Fixture", evidence: [evidence]};

function fixture({mobileBlocked = false, leak = false, mobileResponseHeaders = {}} = {}) {
  const calls = [], rows = new Map();
  const version = "ai-dialogue-v1";
  async function fetcher(url, options) {
    assert.equal(new URL(url).origin, "https://vetointelligence.com");
    assert.equal(options.redirect, "error");
    const {method, headers} = options;
    const who = headers.Authorization === "Bearer " + tokenA ? "A" : headers.Authorization === "Bearer " + tokenB ? "B" : null;
    const mobile = headers.Origin === mobileOrigin;
    const {action, payload} = options.body ? JSON.parse(options.body) : {};
    calls.push({method, who, mobile, action});
    const responseHeaders = {
      "cache-control": "private, no-store",
      vary: "Origin, Authorization, Access-Control-Request-Method, Access-Control-Request-Headers",
      ...(mobile ? {"Access-Control-Allow-Origin": mobileOrigin} : {}),
    };
    if (method === "OPTIONS") {
      assert.equal(who, null);
      if (mobileBlocked) return new Response(null, {status: 403});
      return new Response(null, {status: 204, headers: {...responseHeaders,
        "Access-Control-Allow-Methods": headers["Access-Control-Request-Method"],
        "Access-Control-Allow-Headers": headers["Access-Control-Request-Headers"],
        "Access-Control-Max-Age": "0",
      }});
    }
    const send = body => Response.json(body, {headers: {...responseHeaders, ...(mobile ? mobileResponseHeaders : {})}});
    if (method === "GET") return send({code: "AUTHORIZED", scope: "dialogue"});
    const own = who + "/" + payload.conversation_id;
    if (action === "dialogue_ask") {
      const turns = rows.get(own) ?? [];
      assert.equal(payload.include_previous, turns.length > 0);
      rows.set(own, [...turns, {request_id: payload.request_id, ordinal: turns.length + 1, question: payload.question,
        symbol: payload.symbol, locale: payload.locale, state: "complete", reply, created_at: ts}]);
      return send(reply);
    }
    if (action === "dialogue_read") return send({version, conversation_id: payload.conversation_id,
      turns: rows.get(leak ? "A/" + payload.conversation_id : own) ?? []});
    if (action === "dialogue_list") return send({version, conversations: [...rows].filter(([key]) => key.startsWith(who + "/"))
      .map(([key, turns]) => ({conversation_id: key.slice(2), updated_at: ts, turns: turns.length}))});
    assert.equal(action, "dialogue_delete");
    rows.delete(own);
    return send({version, conversation_id: payload.conversation_id, deleted: true});
  }
  return {calls, rows, fetcher};
}

test("separates owner and visitor across Web and Mobile and cleans both test conversations", async () => {
  const f = fixture();
  const receipt = await runOrdinaryDialogueGate({mode: "web-mobile", tokenA, tokenB, fetcher: f.fetcher});
  assert.equal(receipt.result, "PASS");
  assert.equal(receipt.completedNativeTurns, 3);
  assert.equal(receipt.symmetricOwnerControls, true);
  assert.deepEqual(f.calls.filter(x => x.action === "dialogue_ask").map(x => [x.who, x.mobile]), [["A", false], ["A", true], ["B", true]]);
  assert.deepEqual(f.calls.filter(x => x.action === "dialogue_delete").map(x => x.who), ["B", "A", "A", "B"]);
  assert.equal(f.rows.size, 0);
});

test("refuses two tokens for the same account before sending any request", async () => {
  const f = fixture();
  await assert.rejects(runOrdinaryDialogueGate({mode: "web", tokenA, tokenB: jwt("fixture-a", "refresh"), fetcher: f.fetcher}),
    /TWO_DISTINCT_TEST_ACCOUNTS_REQUIRED/);
  assert.equal(f.calls.length, 0);
});

test("blocked Mobile preflight precedes all authenticated requests", async () => {
  const f = fixture({mobileBlocked: true});
  await assert.rejects(runOrdinaryDialogueGate({mode: "web-mobile", tokenA, tokenB, fetcher: f.fetcher}),
    /MOBILE_PREFLIGHT_GET_HTTP_403/);
  assert.deepEqual(f.calls.map(x => [x.method, x.who]), [["OPTIONS", null]]);
});

test("reports a cross-account history leak and still removes the test data", async () => {
  const f = fixture({leak: true});
  await assert.rejects(runOrdinaryDialogueGate({mode: "web", tokenA, tokenB, fetcher: f.fetcher}), /NON_OWNER_HISTORY_VISIBLE/);
  assert.equal(f.rows.size, 0);
});

test("rejects unsafe actual Mobile response headers before any conversation write", async () => {
  for (const mobileResponseHeaders of [
    {"Set-Cookie":"fixture=not-a-real-token"},
    {"Access-Control-Allow-Credentials":"true"},
    {"Access-Control-Allow-Origin":"*"},
    {vary:"Origin"},
  ]) {
    const f = fixture({mobileResponseHeaders});
    await assert.rejects(runOrdinaryDialogueGate({mode:"web-mobile",tokenA,tokenB,fetcher:f.fetcher}), /MOBILE_ACCESS_CORS/);
    assert.equal(f.calls.some(x => x.method === "POST"), false);
    assert.equal(f.rows.size, 0);
  }
});
