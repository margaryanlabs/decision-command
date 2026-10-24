import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { evaluateVetoOneCheck, buildVetoOneShareText, makeVetoOneShareUrl } from "../src/domain/veto-one-miniapp.ts";
import { verifyTelegramInitData } from "../src/lib/telegram-init-data.server.ts";

const input = { side:"LONG", entry:100, stop:97, target:106, positionUsd:1000, accountEquityUsd:5000, maxAccountRiskPct:1, estimatedRoundTripCostPct:0.2 };

test("Mini App uses existing VETO risk math; no trade approval even for low-risk inputs", () => {
  const result = evaluateVetoOneCheck(input);
  assert.ok(result);
  assert.equal(result.preview.estimatedStopLossUsd,30);
  assert.equal(result.preview.accountRiskIncludingCostsPct,0.64);
  assert.equal(result.status,"REVIEW_ONLY");
  assert.equal(result.preview.authorizesTrade,false);
  assert.equal(result.preview.isLive,false);
});
test("Mini App flags over-budget trades and invalid stop direction", () => {
  const over = evaluateVetoOneCheck({...input,positionUsd:4000});
  assert.equal(over?.status,"RISK_WARNING");
  assert.equal(evaluateVetoOneCheck({...input,stop:101}),null);
  assert.equal(evaluateVetoOneCheck({...input,positionUsd:0}),null);
});
test("share is explicit, privacy-minimal, and not a verified performance claim", () => {
  const check = evaluateVetoOneCheck(input);
  assert.ok(check);
  const text = buildVetoOneShareText(check);
  assert.match(text,/Модельный расчёт/);
  assert.doesNotMatch(text,/5000|1000|Гарантирован|одобрен/i);
  const url = makeVetoOneShareUrl("https://example.org/telegram?secret=do-not-share",text);
  const parsed = new URL(url);
  assert.equal(parsed.hostname,"t.me");
  assert.equal(parsed.searchParams.get("url"),"https://example.org/telegram");
  assert.equal(parsed.searchParams.get("text"),text);
  assert.throws(()=>makeVetoOneShareUrl("http://unsafe.example/telegram",text),/INVALID_APP_URL/);
});
const BOT_TOKEN = "12345678:abcdefghijklmnopqrstuvwxyz-long-test-token";
const now = Date.parse("2026-10-24T10:00:00.000Z");
function signedInitData(overrides={}) {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(now/1000)),
    query_id: "AAEESAFE",
    user: JSON.stringify({id:123456789, first_name:"Test"}),
    ...overrides,
  });
  const sorted = [...params].sort(([a],[b])=>a.localeCompare(b))
    .map(([key,value])=>key+"="+value).join("\n");
  const secret = createHmac("sha256","WebAppData").update(BOT_TOKEN).digest();
  params.set("hash",createHmac("sha256",secret).update(sorted).digest("hex"));
  return params.toString();
}
test("valid Telegram HMAC authenticates a fresh numeric ID only",()=>{
  assert.deepEqual(verifyTelegramInitData(signedInitData(), BOT_TOKEN, now),{id:123456789,authDate:now/1000});
});
test("tampered, forged, duplicate, stale and future Telegram init data fail closed",()=>{
  const valid=signedInitData();
  assert.equal(verifyTelegramInitData(valid.replace("123456789","987654321"),BOT_TOKEN,now),null);
  assert.equal(verifyTelegramInitData(valid+"&auth_date=123",BOT_TOKEN,now),null);
  assert.equal(verifyTelegramInitData(valid,BOT_TOKEN,now+301000),null);
  assert.equal(verifyTelegramInitData(valid,BOT_TOKEN,now-31000),null);
  assert.equal(verifyTelegramInitData(valid,undefined,now),null);
  assert.equal(verifyTelegramInitData("hash="+"a".repeat(64),BOT_TOKEN,now),null);
});
test("Mini App does not ship live trading or unverified signal endpoints",()=>{
  const source=readFileSync(new URL("../src/components/telegram/veto-one.tsx", import.meta.url),"utf8");
  assert.match(source,/evaluateVetoOneCheck/);
  assert.match(source,/verified === true/);
  assert.doesNotMatch(source,/openInvoice|sendTransaction|placeOrder\(/);
  const route=readFileSync(new URL("../src/routes/telegram.tsx",import.meta.url),"utf8");
  assert.match(route,/createFileRoute\("\/telegram"\)/);
});
