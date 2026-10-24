import test from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { readVetoOnePulse, handleVetoPulseFollows } from "../src/lib/veto-one-pulse.server.ts";
import { VETO_ONE_PUBLICATION_TOKEN } from "../src/domain/veto-one-publications.ts";

const channel="-1001234567890";
const receiptId=randomUUID();
const summary="VETO ONE / ПРОВЕРКА РИСКА\nРиск до стопа: 3%\nНе торговый сигнал.";
const sha=(value)=>createHash("sha256").update(value,"utf8").digest("hex");
const TOKEN="12345678:abcdefghijklmnopqrstuvwxyz-long-test-token";
function signed(timestamp=Date.now()){
  const params=new URLSearchParams({
    auth_date:String(Math.floor(timestamp/1000)),
    user:JSON.stringify({id:12345,first_name:"Пользователь"}),
  });
  const sorted=[...params].sort(([a],[b])=>a.localeCompare(b))
    .map(([key,value])=>key+"="+value).join("\n");
  const secret=createHmac("sha256","WebAppData").update(TOKEN).digest();
  params.set("hash",createHmac("sha256",secret).update(sorted).digest("hex"));
  return params.toString();
}
const CURRENT=Date.parse("2026-10-24T12:00:00Z");
const publishTime=new Date(CURRENT-15000).toISOString();
const issuedTime=new Date(CURRENT-20000).toISOString();
function mockReply(url,options={},badHash=false){
  const name=new URL(String(url)).pathname.split("/").at(-1);
  if(name==="veto_one_community_channels")
    return Response.json([{channel_id:channel,title:"Открытый канал",registered_at:issuedTime}]);
  if(name==="veto_one_publications")return Response.json([{
    receipt_id:receiptId,channel_id:channel,telegram_posted_at:publishTime,
    message_sha256:badHash?"0".repeat(64):sha(summary+VETO_ONE_PUBLICATION_TOKEN+receiptId),
  }]);
  if(name==="veto_one_receipts")return Response.json([{
    id:receiptId,channel_id:channel,title:"Проверка риска",
    risk_summary:summary,summary_sha256:sha(summary),issued_at:issuedTime,account_equity:10000,
  }]);
  if(name==="veto_one_pulse_follows"){
    if(options.method==="POST"||options.method==="DELETE")return new Response("",{status:204});
    return Response.json([]);
  }
  throw Error("Unexpected mock endpoint "+name);
}
async function withDbMock(fn) {
  const oldFetch=globalThis.fetch,oldUrl=process.env.SUPABASE_URL,oldKey=process.env.SUPABASE_SECRET_KEY;
  process.env.SUPABASE_URL="https://veto-one.supabase.co";
  process.env.SUPABASE_SECRET_KEY="test-secret-key-not-for-production-123";
  try{return await fn();}
  finally{
    globalThis.fetch=oldFetch;
    if(oldUrl===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=oldUrl;
    if(oldKey===undefined)delete process.env.SUPABASE_SECRET_KEY;else process.env.SUPABASE_SECRET_KEY=oldKey;
  }
}
test("Pulse shows only verified public post evidence without user secrets or PnL",async()=>{
  await withDbMock(async()=>{
    globalThis.fetch=(url,options)=>mockReply(url,options);
    const result=await readVetoOnePulse(CURRENT);
    assert.equal(result.status,200);
    assert.equal(result.events.length,1);
    assert.equal(result.events[0].channelTitle,"Открытый канал");
    assert.equal(result.events[0].source,"TELEGRAM_CHANNEL_POST");
    assert.doesNotMatch(JSON.stringify(result),/account_equity|10000|telegram_user_id|profit/);
  });
});
test("Pulse drops mismatched proofs, and never invents a replacement event",async()=>{
  await withDbMock(async()=>{
    globalThis.fetch=(url,options)=>mockReply(url,options,true);
    const result=await readVetoOnePulse(CURRENT);
    assert.equal(result.status,200);
    assert.deepEqual(result.events,[]);
  });
});
test("Pulse fails closed if data source is down",async()=>{
  await withDbMock(async()=>{
    globalThis.fetch=async()=>{throw Error("network unavailable");};
    const result=await readVetoOnePulse(CURRENT);
    assert.equal(result.status,503);
    assert.equal("events" in result,false);
  });
});
test("Private follows require fresh signed initData; no user IDs from the client",async()=>{
  await withDbMock(async()=>{
    globalThis.fetch=(url,options)=>mockReply(url,options);
    const request={action:"list",initData:signed()};
    const verified=await handleVetoPulseFollows(request,TOKEN);
    assert.equal(verified.status,200);
    assert.deepEqual(verified.channels,[]);
    assert.equal(verified.notificationsEnabled,false);
    assert.equal((await handleVetoPulseFollows({...request,telegram_user_id:999},TOKEN)).status,400);
    assert.equal((await handleVetoPulseFollows({...request,initData:"invalid"},TOKEN)).status,401);
    assert.equal((await handleVetoPulseFollows({action:"follow",channelId:"@fake",initData:signed()},TOKEN)).status,400);
  });
});
test("Following and unfollowing are private writes and not bot notifications",async()=>{
  await withDbMock(async()=>{
    const requests=[];
    globalThis.fetch=async(url,options={})=>{
      requests.push({url:String(url),method:options.method||"GET",body:options.body});
      return mockReply(url,options);
    };
    const payload={initData:signed(),channelId:channel};
    const joined=await handleVetoPulseFollows({...payload,action:"follow"},TOKEN);
    assert.equal(joined.status,200);
    assert.equal(joined.notificationsEnabled,false);
    const left=await handleVetoPulseFollows({...payload,action:"unfollow"},TOKEN);
    assert.equal(left.status,200);
    assert.ok(requests.some(x=>x.method==="POST"&&x.url.includes("veto_one_pulse_follows")));
    assert.ok(requests.some(x=>x.method==="DELETE"&&x.url.includes("veto_one_pulse_follows")));
    assert.ok(requests.every(x=>!x.url.includes("api.telegram.org")));
  });
});
test("Pulse UI is Russian-first, read-only and feature-gated",()=>{
  const api=readFileSync(new URL("../src/routes/api.telegram.pulse.ts",import.meta.url),"utf8");
  const ui=readFileSync(new URL("../src/components/telegram/veto-one-pulse.tsx",import.meta.url),"utf8");
  assert.match(api,/VETO_ONE_PULSE_ENABLED/);
  assert.match(ui,/Важное|Избранное/);
  assert.match(ui,/Сообщения в личный Telegram не отправляются/);
  assert.doesNotMatch(ui,/openInvoice|placeOrder\(|sendMessage\(/);
});
