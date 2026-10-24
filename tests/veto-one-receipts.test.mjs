import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { evaluateVetoOneCheck, buildVetoOneShareText } from "../src/domain/veto-one-miniapp.ts";
import { parseVetoReceiptDraft, publicVetoReceiptUrl } from "../src/domain/veto-one-receipts.ts";
import { telegramUserAdminOfChannel, parseTelegramVerifiedSubmission } from "../src/lib/veto-one-receipts.server.ts";
import { readFileSync } from "node:fs";

const input={side:"LONG",entry:100,stop:97,target:106,positionUsd:1000,accountEquityUsd:5000,maxAccountRiskPct:1,estimatedRoundTripCostPct:0.2};
function draft(){
  return { channelId:"-1001234567890", title:"Проверка риска перед сделкой",
    riskSummary:buildVetoOneShareText(evaluateVetoOneCheck(input)),
    requestId:randomUUID() };
}
test("Russian receipt draft accepts only a sanitized, bounded, anonymous VETO risk note",()=>{
  const good=draft();
  const parsed=parseVetoReceiptDraft(good);
  assert.ok(parsed);
  assert.equal(parsed.channelId,good.channelId);
  assert.match(parsed.summaryHash,/^[0-9a-f]{64}$/);
  assert.equal(parseVetoReceiptDraft({...good,channelId:"@mychannel"}),null);
  assert.equal(parseVetoReceiptDraft({...good,title:"https://example.com"}),null);
  assert.equal(parseVetoReceiptDraft({...good,riskSummary:"VETO ONE / ПРОВЕРКА РИСКА\nФальшивый сигнал"}),null);
  assert.equal(parseVetoReceiptDraft({...good,riskSummary:good.riskSummary+"<script>"}),null);
  assert.equal(parseVetoReceiptDraft({...good,privateKey:"secret"}),null);
});
test("Public receipt URL is a bounded Telegram route and never includes secret query",()=>{
  const id=randomUUID();
  assert.equal(publicVetoReceiptUrl("https://veto.example/telegram?secret=hidden",id),
    "https://veto.example/telegram?receipt="+id);
  assert.throws(()=>publicVetoReceiptUrl("javascript:evil",id),/INVALID_RECEIPT_ORIGIN/);
  assert.throws(()=>publicVetoReceiptUrl("https://veto.example","invalid"),/INVALID_RECEIPT_ID/);
});
const TOKEN="12345678:abcdefghijklmnopqrstuvwxyz-long-test-token";
function signed(timestamp=Date.now()){
  const p=new URLSearchParams({
    auth_date:String(Math.floor(timestamp/1000)),
    user:JSON.stringify({id:12345,first_name:"Тест"}),
  });
  const sorted=[...p.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+"="+v).join("\n");
  const secret=createHmac("sha256","WebAppData").update(TOKEN).digest();
  p.set("hash",createHmac("sha256",secret).update(sorted).digest("hex"));
  return p.toString();
}
test("Receipts require a fresh valid Telegram signature and identity",()=>{
  const approved=parseTelegramVerifiedSubmission({initData:signed(),draft:draft()},TOKEN);
  assert.equal(approved?.userId,12345);
  assert.match(approved?.draft.summaryHash || "",/^[a-f0-9]{64}$/);
  assert.equal(parseTelegramVerifiedSubmission({initData:signed(Date.now()-400_000),draft:draft()},TOKEN),null);
  assert.equal(parseTelegramVerifiedSubmission({initData:"forged",draft:draft()},TOKEN),null);
});
test("Channel gate requires an actual channel, bot admin and user admin",async()=>{
  const previous=globalThis.fetch;
  let userStatus="administrator", botStatus="administrator",chatType="channel";
  globalThis.fetch=async (url,options)=>{
    const method=String(url).split("/").pop();
    const body=JSON.parse(options.body);
    if(method==="getMe")return {ok:true,json:async()=>({ok:true,result:{id:902}})};
    if(method==="getChat")return {ok:true,json:async()=>({ok:true,result:{type:chatType}})};
    if(method==="getChatMember")return {ok:true,json:async()=>({ok:true,result:{status:body.user_id===902?botStatus:userStatus}})};
    throw Error("Unexpected method");
  };
  try{
    assert.equal(await telegramUserAdminOfChannel(TOKEN,"-1001234567890",12345),true);
    userStatus="member";
    assert.equal(await telegramUserAdminOfChannel(TOKEN,"-1001234567890",12345),false);
    userStatus="creator";botStatus="member";
    assert.equal(await telegramUserAdminOfChannel(TOKEN,"-1001234567890",12345),false);
    botStatus="administrator";chatType="supergroup";
    assert.equal(await telegramUserAdminOfChannel(TOKEN,"-1001234567890",12345),false);
  }finally{globalThis.fetch=previous;}
});
test("Russian-first client has no legacy English UX statuses",()=>{
  const client=readFileSync(new URL("../src/components/telegram/veto-one.tsx",import.meta.url),"utf8");
  const history=readFileSync(new URL("../src/components/telegram/veto-one-verified.tsx",import.meta.url),"utf8");
  assert.doesNotMatch(client,/GUEST MODE|RISK READOUT|THE DECISION STANDARD|PRIVATE BY DEFAULT|>LONG<|>SHORT</);
  assert.match(client,/ГОСТЕВОЙ РЕЖИМ/);
  assert.match(history,/Регистри|квитанц|Квитанц/i);
});
test("No bot actions, exchange connection or Stars invoice hidden in the release",()=>{
  for(const path of ["../src/components/telegram/veto-one.tsx","../src/components/telegram/veto-one-verified.tsx"]){
    const c=readFileSync(new URL(path,import.meta.url),"utf8");
    assert.doesNotMatch(c,/openInvoice|sendTransaction|placeOrder\(/);
  }
});
