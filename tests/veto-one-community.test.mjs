import test from "node:test";
import assert from "node:assert/strict";
import { createHmac,createHash,randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  parseVetoOneCommunityAction,sanitizeCommunityDirectory,assembleVetoCommunityFeed,
} from "../src/domain/veto-one-community.ts";
import {
  setVetoOneCommunityVisibility,getVetoOneCommunityList,getVetoOneCommunityChannel,verifyVetoOneCommunityEvidence,
} from "../src/lib/veto-one-community.server.ts";
import { VETO_ONE_PUBLICATION_TOKEN } from "../src/domain/veto-one-publications.ts";

const CHANNEL="-1001234567890",SECOND="-1001234567891";
const receiptId=randomUUID(),receipt2=randomUUID();
const realSummary="VETO ONE / ПРОВЕРКА РИСКА\\nСценарий: модельный расчёт";
const sha=(value)=>createHash("sha256").update(value,"utf8").digest("hex");
test("Visibility input is strictly bounded, titles are not client controlled",()=>{
  assert.deepEqual(parseVetoOneCommunityAction({action:"join",channelId:CHANNEL}),{action:"join",channelId:CHANNEL});
  assert.equal(parseVetoOneCommunityAction({action:"join",channelId:CHANNEL,title:"Fake Verified"}),null);
  assert.equal(parseVetoOneCommunityAction({action:"delete",channelId:CHANNEL}),null);
  assert.equal(parseVetoOneCommunityAction({action:"join",channelId:"@tradingtips"}),null);
});
test("Directory drops personal identifiers and malformed/unlisted data",()=>{
  const rows=[
    {channel_id:CHANNEL,title:"Прозрачные сделки",registered_at:"2026-10-24T12:00:00Z",telegram_user_id:1234,listed:true},
    {channel_id:CHANNEL,title:"Дубликат",registered_at:"2026-10-24T13:00:00Z"},
    {channel_id:"not-channel",title:"Неверно",registered_at:"2026-10-24T12:00:00Z"},
  ];
  const result=sanitizeCommunityDirectory(rows);
  assert.equal(result.length,1);
  assert.equal(result[0].title,"Прозрачные сделки");
  assert.doesNotMatch(JSON.stringify(result),/telegram_user_id|1234|Дубликат/);
});
test("Published evidence is scoped to exactly one channel and source matches",()=>{
  const posts=[
    {receipt_id:receiptId,channel_id:CHANNEL,message_id:1,telegram_posted_at:"2026-10-24T12:00:00Z"},
    {receipt_id:receipt2,channel_id:SECOND,message_id:2,telegram_posted_at:"2026-10-24T12:01:00Z"},
  ];
  const receipts=[
    {id:receiptId,channel_id:CHANNEL,title:"Проверка торговой идеи",risk_summary:"VETO ONE / ПРОВЕРКА РИСКА\nНе торговый сигнал",issued_at:"2026-10-24T11:59:00Z",telegram_user_id:9999,positionUsd:123456},
    {id:receipt2,channel_id:SECOND,title:"Чужая публикация",risk_summary:"VETO ONE / ПРОВЕРКА РИСКА\nЧужая",issued_at:"2026-10-24T12:00:00Z"},
  ];
  const result=assembleVetoCommunityFeed(CHANNEL,posts,receipts);
  assert.equal(result.length,1);
  assert.equal(result[0].receiptId,receiptId);
  assert.doesNotMatch(JSON.stringify(result),/9999|123456|Чужая/);
});

const TOKEN="12345678:abcdefghijklmnopqrstuvwxyz-long-test-token";
function signed(){
  const params=new URLSearchParams({
    auth_date:String(Math.floor(Date.now()/1000)),
    user:JSON.stringify({id:1234567,first_name:"Тест"}),
  });
  const sorted=[...params].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+"="+v).join("\n");
  const secret=createHmac("sha256","WebAppData").update(TOKEN).digest();
  params.set("hash",createHmac("sha256",secret).update(sorted).digest("hex"));
  return params.toString();
}
test("Channel opt-in checks Telegram identity, bot and admin; uses Telegram title",async()=>{
  const oldFetch=globalThis.fetch,oldUrl=process.env.SUPABASE_URL,oldKey=process.env.SUPABASE_SECRET_KEY;
  process.env.SUPABASE_URL="https://veto-one.supabase.co";
  process.env.SUPABASE_SECRET_KEY="test-secret-key-for-internal-tests-123";
  let role="administrator",submitted:unknown=null;
  globalThis.fetch=async (url,options={})=>{
    const path=String(url);
    if(path.endsWith("/getMe"))return Response.json({ok:true,result:{id:902}});
    if(path.endsWith("/getChat"))return Response.json({ok:true,result:{id:Number(CHANNEL),type:"channel",title:"Реальное имя из Telegram"}});
    if(path.endsWith("/getChatMember"))return Response.json({ok:true,result:{status:role}});
    if(path.includes("veto_one_community_channels") && options.method==="POST"){
      submitted=JSON.parse(options.body);
      return Response.json([{channel_id:CHANNEL,title:"Реальное имя из Telegram",listed:true,registered_at:"2026-10-24T12:00:00Z"}]);
    }
    throw Error("unexpected mock request "+path);
  };
  try{
    const action={initData:signed(),action:{action:"join",channelId:CHANNEL}};
    const approved=await setVetoOneCommunityVisibility(action,TOKEN);
    assert.equal(approved.status,200);
    assert.equal(approved.channel.title,"Реальное имя из Telegram");
    assert.equal(submitted.title,"Реальное имя из Telegram");
    assert.equal(submitted.registered_by,1234567);
    role="member";
    const rejected=await setVetoOneCommunityVisibility(action,TOKEN);
    assert.equal(rejected.status,403);
    assert.equal((await setVetoOneCommunityVisibility({...action,title:"Fake"},TOKEN)).status,400);
    assert.equal((await setVetoOneCommunityVisibility({...action,initData:"fake"},TOKEN)).status,401);
  }finally{
    globalThis.fetch=oldFetch;
    if(oldUrl===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=oldUrl;
    if(oldKey===undefined)delete process.env.SUPABASE_SECRET_KEY;else process.env.SUPABASE_SECRET_KEY=oldKey;
  }
});
test("Public feed rejects mismatched publication and receipt hashes",()=>{
  const receipt={id:receiptId,channel_id:CHANNEL,risk_summary:realSummary,summary_sha256:sha(realSummary)};
  const post={receipt_id:receiptId,channel_id:CHANNEL,message_sha256:sha(realSummary+VETO_ONE_PUBLICATION_TOKEN+receiptId)};
  assert.equal(verifyVetoOneCommunityEvidence(post,receipt),true);
  assert.equal(verifyVetoOneCommunityEvidence({...post,message_sha256:"0".repeat(64)},receipt),false);
  assert.equal(verifyVetoOneCommunityEvidence(post,{...receipt,risk_summary:"подмена"}),false);
  assert.equal(verifyVetoOneCommunityEvidence({...post,channel_id:SECOND},receipt),false);
});
test("Public directory and channel profile do not leak administrator or balance details",async()=>{
  const oldFetch=globalThis.fetch,oldUrl=process.env.SUPABASE_URL,oldKey=process.env.SUPABASE_SECRET_KEY;
  process.env.SUPABASE_URL="https://veto-one.supabase.co";
  process.env.SUPABASE_SECRET_KEY="test-secret-key-for-internal-tests-123";
  globalThis.fetch=async url=>{
    const u=new URL(String(url));
    if(u.pathname.endsWith("veto_one_community_channels")){
      return Response.json([{channel_id:CHANNEL,title:"Открытый канал",registered_at:"2026-10-24T12:00:00Z",registered_by:9837}]);
    }
    if(u.pathname.endsWith("veto_one_publications")){
      return Response.json([{receipt_id:receiptId,channel_id:CHANNEL,message_id:8,
        telegram_posted_at:"2026-10-24T14:00:00Z",
        message_sha256:sha(realSummary+VETO_ONE_PUBLICATION_TOKEN+receiptId)}]);
    }
    if(u.pathname.endsWith("veto_one_receipts")){
      return Response.json([{id:receiptId,channel_id:CHANNEL,title:"Проверка риска",risk_summary:"VETO ONE / ПРОВЕРКА РИСКА\nСценарий: модельный расчёт",issued_at:"2026-10-24T13:58:00Z",telegram_user_id:9837,accountEquity:10000}]);
    }
    throw Error("unknown URL "+u.pathname);
  };
  try{
    const list=await getVetoOneCommunityList();
    assert.equal(list.status,200);
    assert.equal(list.channels.length,1);
    const feed=await getVetoOneCommunityChannel(CHANNEL);
    assert.equal(feed.status,200);
    assert.equal(feed.publicationWindow.length,1);
    assert.equal(feed.notPerformance,true);
    assert.doesNotMatch(JSON.stringify({list,feed}),/telegram_user_id|accountEquity|10000/);
  }finally{
    globalThis.fetch=oldFetch;
    if(oldUrl===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=oldUrl;
    if(oldKey===undefined)delete process.env.SUPABASE_SECRET_KEY;else process.env.SUPABASE_SECRET_KEY=oldKey;
  }
});
test("Community is disabled behind a feature flag in the API and interface is Russian-first",()=>{
  const api=readFileSync(new URL("../src/routes/api.telegram.community.ts",import.meta.url),"utf8");
  const ui=readFileSync(new URL("../src/components/telegram/veto-one-community.tsx",import.meta.url),"utf8");
  assert.match(api,/VETO_ONE_COMMUNITY_ENABLED/);
  assert.match(ui,/Подключённые сообщества/);
  assert.match(ui,/Скрыть мой канал/);
  assert.doesNotMatch(ui,/Guaranteed profit|Win rate|Verified PNL/);
});
