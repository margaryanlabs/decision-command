import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { evaluateVetoOneCheck, buildVetoOneShareText } from "../src/domain/veto-one-miniapp.ts";
import { makeVetoOneChannelPost, matchesVetoOneReceipt, parseVetoOneChannelPost } from "../src/domain/veto-one-publications.ts";
import { verifyVetoTelegramWebhookSecret } from "../src/lib/veto-one-publications.server.ts";

const example={side:"LONG",entry:100,stop:96,positionUsd:1000,accountEquityUsd:5000,maxAccountRiskPct:1,estimatedRoundTripCostPct:0.2};
const check=evaluateVetoOneCheck(example);
const receiptId=randomUUID();
const issued="2026-10-24T15:00:00Z";
const posted="2026-10-24T15:01:00Z";
const text=makeVetoOneChannelPost(check,receiptId);
const update=(overrides={})=>({
  update_id:443,
  channel_post:{
    message_id:17,date:Math.floor(Date.parse(posted)/1000),
    chat:{id:-1001234567890,type:"channel"},
    text,
  },
  ...overrides,
});
test("Only an original Telegram channel_post can be recognized as a publication",()=>{
  const event=parseVetoOneChannelPost(update(),Date.parse(posted));
  assert.ok(event);
  assert.equal(event.receiptId,receiptId);
  assert.equal(event.channelId,"-1001234567890");
  assert.equal(event.messageId,17);
  assert.equal(parseVetoOneChannelPost({update_id:443,edited_channel_post:update().channel_post},Date.parse(posted)),null);
  assert.equal(parseVetoOneChannelPost(update({update_id:"443"}),Date.parse(posted)),null);
  assert.equal(parseVetoOneChannelPost(update({channel_post:{...update().channel_post,chat:{id:-1001234567890,type:"supergroup"}}}),Date.parse(posted)),null);
  assert.equal(parseVetoOneChannelPost(update(),Date.parse(posted)+8*86400000),null);
});
test("Publishing exact full summary, channel, receipt and time is mandatory",()=>{
  const event=parseVetoOneChannelPost(update(),Date.parse(posted));
  assert.ok(event);
  const receipt={id:receiptId,channel_id:"-1001234567890",
    risk_summary:buildVetoOneShareText(check),issued_at:issued};
  assert.equal(matchesVetoOneReceipt(event,receipt),true);
  assert.equal(matchesVetoOneReceipt(event,{...receipt,channel_id:"-1000000098765"}),false);
  assert.equal(matchesVetoOneReceipt(event,{...receipt,risk_summary:"другой текст"}),false);
  assert.equal(matchesVetoOneReceipt(event,{...receipt,issued_at:"2026-10-25T15:00:00Z"}),false);
  assert.equal(matchesVetoOneReceipt({...event,messageText:"Публикуем отличный сигнал\nКвитанция VETO: "+receiptId},receipt),false);
});
test("Never trust a client-supplied webhook secret or an empty secret",()=>{
  const secret="correct_test_WEBHOOK_secret_12345678";
  assert.equal(verifyVetoTelegramWebhookSecret(secret,secret),true);
  assert.equal(verifyVetoTelegramWebhookSecret("wrong-secret",secret),false);
  assert.equal(verifyVetoTelegramWebhookSecret(secret,undefined),false);
  assert.equal(verifyVetoTelegramWebhookSecret("",secret),false);
  assert.equal(verifyVetoTelegramWebhookSecret(secret,"short"),false);
});
test("Actual publication flow stays disabled by default and carries no execution actions",()=>{
  const route=readFileSync(new URL("../src/routes/api.telegram.channel-post.ts",import.meta.url),"utf8");
  assert.match(route,/VETO_ONE_PUBLICATIONS_ENABLED/);
  assert.match(route,/x-telegram-bot-api-secret-token/);
  assert.doesNotMatch(route,/sendOrder|placeOrder|openInvoice/);
});
