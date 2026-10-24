import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseVetoPrivateBotEvent } from "../src/domain/veto-one-private-bot.ts";
import {
  attemptVetoOneDelivery,parseVetoClaimedJob,verifyVetoDispatchSecret,
} from "../src/lib/veto-one-delivery.server.ts";

const user=12345678;
const privateMessage=(text,update_id=900)=>({
  update_id,message:{message_id:13,date:1792880000,
    chat:{id:user,type:"private"},from:{id:user,is_bot:false},text},
});
test("Only actual private /start and /stop are recognized",()=>{
  assert.deepEqual(parseVetoPrivateBotEvent(privateMessage("/start"))?.action,"started");
  assert.deepEqual(parseVetoPrivateBotEvent(privateMessage("/start vetoone"))?.action,"started");
  assert.deepEqual(parseVetoPrivateBotEvent(privateMessage("/stop"))?.action,"stopped");
  assert.equal(parseVetoPrivateBotEvent(privateMessage("/start spam-campaign")),null);
  assert.equal(parseVetoPrivateBotEvent({...privateMessage("/start"),message:{
    ...privateMessage("/start").message,chat:{id:-1001234567890,type:"supergroup"},
  }}),null);
  assert.equal(parseVetoPrivateBotEvent({...privateMessage("/stop"),message:{
    ...privateMessage("/stop").message,from:{id:user+1,is_bot:false},
  }}),null);
  assert.equal(parseVetoPrivateBotEvent({...privateMessage("/stop"),update_id:"900"}),null);
  assert.equal(parseVetoPrivateBotEvent({update_id:101,my_chat_member:{
    chat:{id:user,type:"private"},new_chat_member:{status:"kicked"},
  }})?.action,"blocked");
  assert.equal(parseVetoPrivateBotEvent({update_id:102,my_chat_member:{
    chat:{id:-1001234567890,type:"channel"},new_chat_member:{status:"kicked"},
  }}),null);
});
test("Dispatch secret and claims are strict; never accept an arbitrary message",()=>{
  const secret="veto_one_internal_TEST_secret_only_123456789";
  assert.equal(verifyVetoDispatchSecret(secret,secret),true);
  assert.equal(verifyVetoDispatchSecret("wrong",secret),false);
  assert.equal(verifyVetoDispatchSecret(secret,undefined),false);
  assert.equal(verifyVetoDispatchSecret(secret,"short"),false);
  const id=randomUUID();
  const claim=[{job_id:22,telegram_user_id:user,receipt_id:id,
    message_text:"VETO ONE · Проверенная публикация\n"+
      "VETO ONE / ПРОВЕРКА РИСКА\nНе торговый сигнал и не допуск к сделке."}];
  assert.ok(parseVetoClaimedJob(claim));
  assert.equal(parseVetoClaimedJob([{...claim[0],message_text:"Подпишись и заработай!"}]),null);
  assert.equal(parseVetoClaimedJob([{...claim[0],telegram_user_id:0}]),null);
  assert.equal(parseVetoClaimedJob([claim[0],claim[0]]),null);
});
async function withHarness(fn) {
  const oldFetch=globalThis.fetch;
  const env=["SUPABASE_URL","SUPABASE_SECRET_KEY","VETO_TELEGRAM_BOT_TOKEN",
    "VETO_ONE_DELIVERY_ENABLED","VETO_ONE_PRIVATE_BOT_EVENTS_ENABLED"];
  const previous=Object.fromEntries(env.map(key=>[key,process.env[key]]));
  process.env.SUPABASE_URL="https://one-delivery.supabase.co";
  process.env.SUPABASE_SECRET_KEY="test-secret-key-for-mock-delivery-123";
  process.env.VETO_TELEGRAM_BOT_TOKEN="12345678:abcdefghijklmnopqrstuvwxyz";
  process.env.VETO_ONE_DELIVERY_ENABLED="true";
  process.env.VETO_ONE_PRIVATE_BOT_EVENTS_ENABLED="true";
  try{return await fn();}
  finally{
    globalThis.fetch=oldFetch;
    for(const key of env){
      if(previous[key]===undefined)delete process.env[key];
      else process.env[key]=previous[key];
    }
  }
}
const claim=[{job_id:19,telegram_user_id:user,receipt_id:randomUUID(),
  message_text:"VETO ONE · Проверенная публикация\n"+
    "VETO ONE / ПРОВЕРКА РИСКА\nРиск до стопа: 3%\nНе торговый сигнал."}];
test("All delivery flags OFF means zero network calls",async()=>{
  await withHarness(async()=>{
    let calls=0;globalThis.fetch=async()=>{calls++;throw Error("NETWORK_FORBIDDEN");};
    process.env.VETO_ONE_DELIVERY_ENABLED="false";
    assert.equal((await attemptVetoOneDelivery()).code,"DELIVERY_DISABLED");
    assert.equal(calls,0);
  });
});
test("Allowed job makes exactly one Telegram sendMessage and a terminal DB completion",async()=>{
  await withHarness(async()=>{
    const calls=[];
    globalThis.fetch=async (url,options={})=>{
      const dest=String(url);calls.push({dest,options});
      if(dest.endsWith("/veto_one_claim_delivery_job"))return Response.json(claim);
      if(dest.endsWith("/veto_one_delivery_still_allowed"))return Response.json(true);
      if(dest.endsWith("/veto_one_complete_delivery_job"))return Response.json(true);
      if(dest.includes("/sendMessage"))
        return Response.json({ok:true,result:{message_id:211}});
      throw Error("unexpected "+dest);
    };
    const result=await attemptVetoOneDelivery();
    assert.deepEqual(result,{code:"DELIVERED",dispatched:true});
    const sends=calls.filter(x=>x.dest.endsWith("/sendMessage"));
    assert.equal(sends.length,1);
    assert.equal(JSON.parse(sends[0].options.body).chat_id,user);
    const completion=calls.find(x=>x.dest.endsWith("/veto_one_complete_delivery_job"));
    assert.equal(JSON.parse(completion.options.body).p_sent,true);
    assert.equal(JSON.parse(completion.options.body).p_message_id,211);
  });
});
test("Revoked consent blocks send even after a job was claimed",async()=>{
  await withHarness(async()=>{
    let calls=0;
    globalThis.fetch=async (url)=>{
      calls++;
      if(String(url).endsWith("/veto_one_claim_delivery_job"))return Response.json(claim);
      if(String(url).endsWith("/veto_one_delivery_still_allowed"))return Response.json(false);
      if(String(url).endsWith("/veto_one_complete_delivery_job"))return Response.json(true);
      throw Error("send forbidden");
    };
    assert.equal((await attemptVetoOneDelivery()).code,"CONSENT_REVOKED");
    assert.equal(calls,3);
  });
});
test("Telegram 403 revokes consent and does not attempt a second send",async()=>{
  await withHarness(async()=>{
    const paths=[];
    globalThis.fetch=async (url)=>{
      const str=String(url);paths.push(str);
      if(str.endsWith("/veto_one_claim_delivery_job"))return Response.json(claim);
      if(str.endsWith("/veto_one_delivery_still_allowed"))return Response.json(true);
      if(str.endsWith("/sendMessage"))return Response.json({ok:false,description:"Forbidden"},{status:403});
      if(str.endsWith("/veto_one_revoke_delivery_after_denial"))return Response.json(true);
      if(str.endsWith("/veto_one_complete_delivery_job"))return Response.json(true);
      throw Error("unexpected mock");
    };
    assert.equal((await attemptVetoOneDelivery()).code,"DELIVERY_FAILED_NO_RETRY");
    assert.equal(paths.filter(x=>x.endsWith("/sendMessage")).length,1);
    assert.equal(paths.filter(x=>x.endsWith("/veto_one_revoke_delivery_after_denial")).length,1);
  });
});
test("SQL prevents automatic sending without a fresh separate delivery consent",()=>{
  const sql=readFileSync(new URL("../db/migrations/20261024_veto_one_delivery_foundation.sql",import.meta.url),"utf8");
  const hook=readFileSync(new URL("../src/routes/api.telegram.channel-post.ts",import.meta.url),"utf8");
  const route=readFileSync(new URL("../src/routes/api.telegram.delivery.ts",import.meta.url),"utf8");
  assert.match(sql,/delivery_consented_at is not null/);
  assert.match(sql,/enabled boolean not null default false/);
  assert.match(sql,/unique\(telegram_user_id,receipt_id\)/);
  assert.match(sql,/skip locked/);
  assert.match(sql,/attempts>=cap/);
  assert.match(sql,/p_action<>'started'/);
  assert.match(hook,/parseVetoPrivateBotEvent/);
  assert.match(route,/x-veto-delivery-secret/);
  assert.match(route,/VETO_ONE_DELIVERY_ENABLED/);
  assert.match(sql,/revoke all on function public.veto_one_claim_delivery_job\(\)/);
});
