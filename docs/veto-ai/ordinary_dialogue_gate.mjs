import {randomUUID} from "node:crypto";
import {pathToFileURL} from "node:url";
import {verifySymmetricHistories} from "./ordinary_dialogue_isolation.mjs";
import {decodeConversation, decodeConversationList, decodeReply, verifiedCandles} from "../../src/domain/veto-ai-dialogue.ts";
import {acceptsPreflight, origin as mobileOrigin} from "../../mobile/scripts/api-preflight-contract.mjs";

const api = "https://vetointelligence.com";
const dialogue = "/api/veto-synapse";
const asset = "BTCUSDT";
const access = dialogue + "?access=1";

function require(condition, check) {
  if (!condition) throw new Error(check);
}

function accountId(token) {
  if (typeof token !== "string" || token.length > 8192 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return null;
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    return typeof payload?.sub === "string" ? payload.sub.toLowerCase() : null;
  } catch {
    return null;
  }
}

export async function runOrdinaryDialogueGate({mode, tokenA, tokenB, fetcher = fetch}) {
  require(mode === "web" || mode === "web-mobile", "MODE_REQUIRED");
  const accountA = accountId(tokenA), accountB = accountId(tokenB);
  // These are only a distinct-account check. The gateway verifies both tokens.
  require(accountA && accountB && accountA !== accountB, "TWO_DISTINCT_TEST_ACCOUNTS_REQUIRED");
  const mobile = mode === "web-mobile";
  const send = (path, method, headers, body) => fetcher(api + path, {
    method, headers, body, credentials: "omit", redirect: "error", cache: "no-store",
    signal: AbortSignal.timeout(method === "OPTIONS" ? 10000 : 75000),
  });

  if (mobile) {
    for (const [path, method, requested] of [[access, "GET", "authorization"], [dialogue, "POST", "authorization,content-type"]]) {
      const response = await send(path, "OPTIONS", {
        Origin: mobileOrigin,
        "Access-Control-Request-Method": method,
        "Access-Control-Request-Headers": requested,
      });
      const accepted = acceptsPreflight(response, method, requested);
      await response.body?.cancel();
      require(accepted, "MOBILE_PREFLIGHT_" + method + "_HTTP_" + response.status);
    }
  }

  const client = (token, crossOrigin = false) => async (action, payload) => {
    const isAccess = action === "access";
    const headers = {Accept: "application/json", Authorization: "Bearer " + token};
    if (crossOrigin) headers.Origin = mobileOrigin;
    if (!isAccess) headers["Content-Type"] = "application/json";
    const response = await send(isAccess ? access : dialogue, isAccess ? "GET" : "POST", headers,
      isAccess ? undefined : JSON.stringify({action, payload}));
    const label = (crossOrigin ? "MOBILE_" : "WEB_") + action.toUpperCase();
    try {
      require(response.status === 200, label + "_HTTP_" + response.status);
      const cache = (response.headers.get("cache-control") ?? "").toLowerCase().split(",").map(item => item.trim());
      require(cache.includes("private") && cache.includes("no-store"), label + "_CACHE");
      if (crossOrigin) {
        const vary = (response.headers.get("vary") ?? "").toLowerCase().split(",").map(item => item.trim());
        require(response.headers.get("access-control-allow-origin") === mobileOrigin &&
          !response.headers.has("access-control-allow-credentials") &&
          !response.headers.has("set-cookie") &&
          ["origin", "authorization", "access-control-request-method", "access-control-request-headers"].every(item => vary.includes(item)), label + "_CORS");
      }
      return await response.json();
    } finally {
      if (!response.bodyUsed) await response.body?.cancel();
    }
  };

  const webA = client(tokenA), webB = client(tokenB);
  const readA = mobile ? client(tokenA, true) : webA;
  const readB = mobile ? client(tokenB, true) : webB;
  for (const gateway of new Set([webA, webB, readA, readB])) {
    const result = await gateway("access");
    require(result?.code === "AUTHORIZED" && result?.scope === "dialogue", "ORDINARY_DIALOGUE_SCOPE_REQUIRED");
  }

  const conversation = randomUUID(), visitorConversation = randomUUID();
  const key = {conversation_id: conversation};
  const ask = {...key, request_id: randomUUID(), symbol: asset, locale: "en", question: "Market price",
    include_previous: false, consent_to_store: true};
  const followup = {...ask, request_id: randomUUID(), question: "Financial memory history", include_previous: true};
  async function nativeReply(gateway, payload) {
    const data = await gateway("dialogue_ask", payload);
    const reply = decodeReply(data, asset);
    require(reply?.mode === "RULE_BASED" && data?.llm_calls_attempted === 0, "NATIVE_REPLY_REQUIRED");
    return reply;
  }
  async function read(gateway, id = conversation) {
    const turns = decodeConversation(await gateway("dialogue_read", {conversation_id:id}), id);
    require(turns, "INVALID_CONVERSATION");
    return turns;
  }
  async function list(gateway, id = conversation) {
    const conversations = decodeConversationList(await gateway("dialogue_list", {}));
    require(conversations, "INVALID_HISTORY");
    return conversations.find(row => row.id === id);
  }
  async function remove(gateway, id = conversation) {
    const result = await gateway("dialogue_delete", {conversation_id:id});
    require(result?.version === "ai-dialogue-v1" && result?.deleted === true &&
      result?.conversation_id === id, "INVALID_DELETE_RECEIPT");
  }

  // Use two fresh UUIDs and delete only these generated test conversations.
  for (const gateway of [webA,webB]) {
    for (const id of [conversation,visitorConversation]) {
      require(!(await read(gateway,id)).length && !(await list(gateway,id)), "TEST_CONVERSATION_ALREADY_EXISTS");
    }
  }
  try {
    const reply = await nativeReply(webA, ask);
    const chart = verifiedCandles(reply);
    require(chart && !chart.stale, "OBSERVED_MARKET_CANDLES_REQUIRED");
    const next = await nativeReply(readA, followup);

    const visitorAsk = {...ask, conversation_id: visitorConversation, request_id: randomUUID(), question:"Current market price"};
    const visitorReply = await nativeReply(readB, visitorAsk);
    await verifySymmetricHistories({a:readA,b:readB,idA:conversation,idB:visitorConversation,
      expectedA:[{question:ask.question,answer:reply.answer},{question:followup.question,answer:next.answer}],
      expectedB:[{question:visitorAsk.question,answer:visitorReply.answer}],read,list,remove});
  } finally {
    let cleaned = true;
    for (const [gateway,id] of [[webA,conversation],[webB,visitorConversation]]) {
      try {
        await remove(gateway,id);
        if ((await read(gateway,id)).length || await list(gateway,id)) cleaned = false;
      } catch { cleaned = false; }
    }
    require(cleaned, "TEST_CONVERSATION_CLEANUP_FAILED");
  }
  return {result: "PASS", mode, ordinaryAccounts: 2, completedNativeTurns: 3, observedMarketCandles: true, ownerHistory: true,
    nonOwnerReadListDeleteIsolated: true, symmetricOwnerControls: true, cleanup: true, browserAcceptance: "NOT_RUN"};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, ...extra] = process.argv.slice(2);
  if (extra.length || !["web", "web-mobile"].includes(mode)) {
    console.error("Usage: node --experimental-strip-types docs/veto-ai/ordinary_dialogue_gate.mjs <web|web-mobile>");
    console.error("Set VETO_QA_USER_A_JWT and VETO_QA_USER_B_JWT to access tokens for two dedicated ordinary test accounts.");
    process.exitCode = 2;
  } else {
    try {
      const result = await runOrdinaryDialogueGate({mode, tokenA: process.env.VETO_QA_USER_A_JWT, tokenB: process.env.VETO_QA_USER_B_JWT});
      console.log("VETO_AI_ORDINARY_DIALOGUE_GATE", JSON.stringify(result));
    } catch (error) {
      const reason = typeof error?.message === "string" && /^[A-Z][A-Z_]+(?:\d+)?$/.test(error.message)
        ? error.message : "TRANSPORT_OR_RESPONSE_ERROR";
      console.error("VETO_AI_ORDINARY_DIALOGUE_GATE", JSON.stringify({result: "HOLD", mode, reason}));
      process.exitCode = 1;
    }
  }
}
