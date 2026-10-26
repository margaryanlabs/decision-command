import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  commandFeatureEnabled,
  isSourceCurrent,
  presentCommandDecision,
} from "../src/domain/command-mini-policy.ts";

const view = readFileSync(new URL("../src/components/mini/veto-command-mini.tsx", import.meta.url), "utf8");
const telegramRoute = readFileSync(new URL("../src/routes/command-mini.tsx", import.meta.url), "utf8");
const webRoute = readFileSync(new URL("../src/routes/command-web.tsx", import.meta.url), "utf8");

test("Telegram is source/world-only: no crypto decisions, no trade plan, no paper or live trading", () => {
  assert.equal(commandFeatureEnabled("TELEGRAM", "PUBLIC_EYE"), true);
  assert.equal(commandFeatureEnabled("TELEGRAM", "SOURCE_AI"), true);
  for (const feature of ["CRYPTO_DECISIONS", "TRADE_PLAN", "PAPER_AGENT", "LIVE_ORDERS"]) {
    assert.equal(commandFeatureEnabled("TELEGRAM", feature), false);
  }
});
test("web offers original observed decisions but never grants order authority", () => {
  assert.equal(commandFeatureEnabled("WEB", "CRYPTO_DECISIONS"), true);
  assert.equal(commandFeatureEnabled("WEB", "TRADE_PLAN"), false);
  assert.equal(commandFeatureEnabled("WEB", "LIVE_ORDERS"), false);
});
test("stale or unknown decisions cannot be promoted to directional signals", () => {
  assert.equal(presentCommandDecision("ENTER_LONG", false), "UNAVAILABLE");
  assert.equal(presentCommandDecision("VETO", false), "UNAVAILABLE");
  assert.equal(presentCommandDecision("BUY", true), "UNAVAILABLE");
  assert.equal(presentCommandDecision("ENTER_SHORT", true), "ENTER_SHORT");
  assert.equal(isSourceCurrent(Date.now() - 500_000, 20_000, Date.now()), false);
  assert.equal(isSourceCurrent(Date.now() + 20_000, 20_000, Date.now()), false);
});
test("reuses original VETO Eye, original VETO grounded AI and decision read model", () => {
  assert.match(view, /import \{ VetoWorldEye \} from "@\/components\/world\/veto-world-eye"/);
  assert.match(view, /import \{ GroundedAssistant \} from "@\/components\/ai\/grounded-assistant"/);
  assert.match(view, /import \{ useDecisionRadar \} from "@\/data\/intelligence\/use-veto-live"/);
  assert.match(view, /import \{ useWorldEvents \} from "@\/components\/world\/use-world-events"/);
  assert.match(view, /commandFeatureEnabled\(surface, "CRYPTO_DECISIONS"\)/);
  assert.match(view, /presentCommandDecision/);
  assert.doesNotMatch(view, /executeOrder|placeOrder|submitOrder|sendOrder|privateKey/);
  assert.match(telegramRoute, /surface="TELEGRAM"/);
  assert.match(webRoute, /surface="WEB"/);
  assert.match(view, /href="\/gods-eye"/);
  assert.match(view, /worldOnly=\{surface === "TELEGRAM"\}/);
  assert.match(view, /surface === "WEB"/);
});
test("Telegram SDK lifecycle never treats unsafe payload as authentication", () => {
  assert.doesNotMatch(telegramRoute, /\.initDataUnsafe\b/);
  assert.doesNotMatch(telegramRoute, /signInWithPassword|exchangeApiKey|tradeEnabled/);
});
