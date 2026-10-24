import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { buildVetoOneShareText, evaluateVetoOneCheck, makeVetoOneShareUrl } from "../src/domain/veto-one-miniapp.ts";
import { parseVetoReceiptDraft, publicVetoReceiptUrl } from "../src/domain/veto-one-receipts.ts";
import { telegramUserAdminOfChannel, parseTelegramVerifiedSubmission } from "../src/lib/veto-one-receipts.server.ts";

const scenario={side:"LONG",entry:100,stop:97,target:106,positionUsd:1000,accountEquityUsd:5000,maxAccountRiskPct:1,estimatedRoundTripCostPct:0.2};
const request=()=>({channelId:"-1001234567890",title:"Проверка риска перед сделкой",scenario:{...scenario},requestId:randomUUID()});
test("The server must regenerate all receipt text using canonical VETO math",()=>{
  const good=request();
  const parsed=parseVetoReceiptDraft(good);
  assert.ok(parsed);
  assert.equal(parsed.channelId,good.channelId);
  assert.equal(parsed.riskSummary,buildVetoOneShareText(evaluateVetoOneCheck(scenario)));
  assert.match(parsed.summaryHash,/^[0-9a-f]{64}$/);
  assert.doesNotMatch(parsed.riskSummary,/1000|5000/);
  assert.equal(parseVetoReceiptDraft({...good,riskSummary:"Вся прибыль гарантирована"}),null);
  assert.equal(parseVetoReceiptDraft({...good,summaryHash:"fake"}),null);
  assert.equal(parseVetoReceiptDraft({...good,scenario:{...good.scenario,side:"LONG",stop:101}}),null);
  assert.equal(parseVetoReceiptDraft({...good,scenario:{...good.scenario,apiSecret:"private"}}),null);
  assert.equal(parseVetoReceiptDraft({...good,scenario:{...good.scenario,entry:"100"}}),null);
  assert.equal(parseVetoReceiptDraft({...good,channelId:"@mychannel"}),null);
  assert.equal(parseVetoReceiptDraft({...good,title:"https://example.com"}),null);
  assert.equal(parseVetoReceiptDraft({...good,title:"<script>alert(1)</script>"}),null);
});
test("Public receipt URL preserves receipt and strips unrelated query secrets",()=>{
  const id=randomUUID();
  assert.equal(publicVetoReceiptUrl("https://veto.example/telegram?secret=hidden",id),
    "https://veto.example/telegram?receipt="+id);
  const shared=new URL(makeVetoOneShareUrl("https://veto.example/telegram?receipt="+id+"&token=secret","проверка"));
  assert.equal(shared.searchParams.get("url"),"https://veto.example/telegram?receipt="+id);
  assert.doesNotMatch(shared.toString(),/token%3Dsecret/);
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
test("Receipts require fresh Telegram signature and server-computed scenario",()=>{
  const approved=parseTelegramVerifiedSubmission({initData:signed(),draft:request()},TOKEN);
  assert.equal(approved?.userId,12345);
  assert.match(approved?.draft.summaryHash || "",/^[a-f0-9]{64}$/);
  assert.equal(parseTelegramVerifiedSubmission({initData:signed(Date.now()-400000),draft:request()},TOKEN),null);
  assert.equal(parseTelegramVerifiedSubmission({initData:"forged",draft:request()},TOKEN),null);
});
test("Channel gate requires actual channel and both administrators",async()=>{
  const old=globalThis.fetch;
  let userStatus="administrator",botStatus="administrator",chatType="channel";
  globalThis.fetch=async (url,options)=>{
    const method=String(url).split("/").pop();
    const body=JSON.parse(options.body);
    if(method==="getMe")return {ok:true,json:async()=>({ok:true,result:{id:902}})};
    if(method==="getChat")return {ok:true,json:async()=>({ok:true,result:{type:chatType}})};
    if(method==="getChatMember")return {ok:true,json:async()=>({ok:true,result:{status:body.user_id===902?botStatus:userStatus}})};
    throw Error("Unexpected Telegram call");
  };
  try{
    assert.equal(await telegramUserAdminOfChannel(TOKEN,"-1001234567890",12345),true);
    userStatus="member";assert.equal(await telegramUserAdminOfChannel(TOKEN,"-1001234567890",12345),false);
    userStatus="creator";botStatus="member";assert.equal(await telegramUserAdminOfChannel(TOKEN,"-1001234567890",12345),false);
    botStatus="administrator";chatType="supergroup";assert.equal(await telegramUserAdminOfChannel(TOKEN,"-1001234567890",12345),false);
  }finally{globalThis.fetch=old;}
});
test("Russian interface and no payment or execution components",()=>{
  const a=readFileSync(new URL("../src/components/telegram/veto-one.tsx",import.meta.url),"utf8");
  const b=readFileSync(new URL("../src/components/telegram/veto-one-verified.tsx",import.meta.url),"utf8");
  assert.match(a,/ГОСТЕВОЙ РЕЖИМ/);
  assert.match(b,/Квитанция|квитанц/i);
  assert.doesNotMatch(a+b,/GUEST MODE|PRIVATE BY DEFAULT|openInvoice|sendTransaction|placeOrder\(/);
});
