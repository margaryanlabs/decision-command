import assert from "node:assert/strict";
import {createHmac,createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {after,test} from "node:test";
import {PGlite} from "@electric-sql/pglite";
import {Address,Cell} from "@ton/core";
import {keyPairFromSeed,sign} from "@ton/crypto";
import {verifyTelegram} from "../supabase/functions/veto-charts-telegram/verify.ts";
import {digest,eventMessage,notificationDecision,parseEvent} from "../src/lib/telegram/protocol.ts";
import {readTonProof,verifyTonSignature} from "../src/lib/telegram/ton-proof.ts";
import {parseTelegramCandles} from "../src/domain/veto-telegram-markets.ts";
import {installTelegramBot,webhookPath} from "../src/lib/telegram/setup.ts";

const ownerA="aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const ownerB="bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
const invoice="eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee";
const telegramA=556001,telegramB=556002;
const sql=new PGlite();
after(async()=>{await sql.close();});
const query=(stmt,args=[])=>sql.query(stmt,args);
const scalar=async (stmt,args=[])=>Object.values((await query(stmt,args)).rows[0]??{})[0];
const migration=await readFile(new URL("../supabase/charts-migrations/20261121010000_vc_telegram.sql",import.meta.url),"utf8");
await sql.exec(`
 create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create table auth.users(id uuid primary key);
 create table public.vc_billing_memberships(user_id uuid,status text,active_until timestamptz);
 create table public.vc_billing_orders(user_id uuid,status text);
 create table public.vc_entitlements(user_id uuid,tier text,active_until timestamptz);
 grant select,insert,update,delete on all tables in schema public to service_role;
 create table public.vc_helix_paper_runs (
   id uuid primary key,owner_user_id uuid,symbol text,status text,updated_at timestamptz
 );
 create table public.vc_helix_paper_ticks (
   run_id uuid,chain_hash text,event_jsonb jsonb,state_after_jsonb jsonb,exchange_at timestamptz
 );
 insert into auth.users values ('${ownerA}'),('${ownerB}');
`);
await sql.exec(migration);

test("Telegram pool observations split elapsed and forming candles without changing provenance",()=>{
  const hour=3_600_000;
  const boundary=1_795_219_200_000;
  const row=(openTime,close)=>[openTime/1000,1,2,.5,close,181.2];
  const current=row(boundary,1.3);
  const last=row(boundary-hour,1.1);
  const observedAt=boundary+30_000;
  const snapshot=parseTelegramCandles([current,last],"1h",observedAt);
  assert.equal(snapshot.forming.openTime,boundary);
  assert.equal(snapshot.rows[0].closeTime,boundary-1);
  assert.equal(snapshot.rows[0].volume,181.2);
  assert.throws(()=>parseTelegramCandles([last,last],"1h",observedAt));
  assert.throws(()=>parseTelegramCandles([row(boundary+hour,1)],"1h",observedAt));
  assert.throws(()=>parseTelegramCandles([row(boundary,17)],"1h",observedAt));
});

test("inbox watermark migration preserves identities and service-only access",async()=>{
  const sqlPatch=await readFile(new URL("../supabase/charts-migrations/20261121062000_vc_telegram_inbox_read.sql",import.meta.url),"utf8");
  await sql.exec(sqlPatch);
  assert.equal(await scalar("select exists(select 1 from information_schema.columns where table_schema='public' and table_name='vc_telegram_identities' and column_name='paper_inbox_read_at')"),true);
  assert.equal(await scalar("select has_column_privilege('authenticated','public.vc_telegram_identities','paper_inbox_read_at','UPDATE')"),false);
  assert.equal(await scalar("select has_column_privilege('service_role','public.vc_telegram_identities','paper_inbox_read_at','UPDATE')"),true);
});

test("bot setup registers all bilingual commands and keeps pending webhook updates",async()=>{
  const calls=[];
  const origin="https://vetointelligence.com";
  await installTelegramBot(async(method,args)=>calls.push([method,args]),origin,"fixture-secret");
  assert.deepEqual(calls.map(([method])=>method),
    ["setMyCommands","setMyCommands","setMyCommands","setChatMenuButton","setWebhook"]);
  const commandNames=calls[0][1].commands.map(item=>item.command);
  assert.deepEqual(commandNames,["start","app","status","portfolio","positions","decisions","risk","alerts","report","account","help","paysupport"]);
  assert.equal(calls[2][1].language_code,"ru");
  assert.deepEqual(calls[2][1].commands.map(item=>item.command),commandNames);
  assert.equal(calls[3][1].menu_button.web_app.url,origin+"/telegram");
  assert.equal(calls[4][1].url,origin+webhookPath);
  assert.equal(calls[4][1].drop_pending_updates,false);
});

test("initData accepts Telegram HMAC and rejects tampering, duplicate keys and expiry",async()=>{
  const bot="12345678:TEST_TOKEN_123456789_123456789";
  const sign=(data)=>{
    const key=createHmac("sha256","WebAppData").update(bot).digest();
    const check=[...data].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>k+"="+v).join("\n");
    data.set("hash",createHmac("sha256",key).update(check).digest("hex"));
    return data.toString();
  };
  const authDate=String(Math.floor(Date.now()/1000));
  const valid=sign(new URLSearchParams({auth_date:authDate,user:JSON.stringify({id:telegramA,first_name:"VETO"}),query_id:"fixture"}));
  assert.equal((await verifyTelegram(valid,bot)).id,telegramA);
  assert.equal(await verifyTelegram(valid.replace(String(telegramA),String(telegramB)),bot),null);
  assert.equal(await verifyTelegram(valid+"&auth_date="+authDate,bot),null);
  const stale=sign(new URLSearchParams({auth_date:String(Number(authDate)-301),user:JSON.stringify({id:telegramA})}));
  assert.equal(await verifyTelegram(stale,bot),null);
});

test("TON proof binds the network wallet address, app domain, nonce and signing key",async()=>{
  const keys=keyPairFromSeed(Buffer.alloc(32,7));
  const domain="vetointelligence.com", when=Math.floor(Date.now()/1000), nonce="a".repeat(43);
  const walletStateInit=(await readFile(new URL("./fixtures/ton-wallet-v4-state-init.txt",import.meta.url),"utf8")).trim();
  const walletAddress=new Address(0,Cell.fromBase64(walletStateInit).hash());
  const address=walletAddress.toRawString();
  const length=Buffer.alloc(4),time=Buffer.alloc(8);
  length.writeUInt32LE(domain.length);time.writeBigUInt64LE(BigInt(when));
  const hash=(v)=>createHash("sha256").update(v).digest();
  const item=Buffer.concat([Buffer.from("ton-proof-item-v2/"),Buffer.alloc(4),walletAddress.hash,length,Buffer.from(domain),time,Buffer.from(nonce)]);
  const fingerprint=hash(Buffer.concat([Buffer.from([255,255]),Buffer.from("ton-connect"),hash(item)]));
  const body={address,chain:"-239",walletStateInit,publicKey:keys.publicKey.toString("hex"),proof:{
    timestamp:when,domain:{lengthBytes:domain.length,value:domain},payload:nonce,signature:sign(fingerprint,keys.secretKey).toString("base64"),
  }};
  const proof=readTonProof(body,domain);
  assert.ok(proof);
  assert.ok(verifyTonSignature(proof,proof.initialKey));
  assert.equal(verifyTonSignature(proof,Buffer.alloc(32)),false);
  assert.equal(readTonProof(body,"copy.invalid"),null);
  assert.equal(readTonProof({...body,address:"0:"+"1".repeat(64)},domain),null);
  assert.equal(readTonProof(body,domain,(when+301)*1000),null);
});

test("alerts respect midnight quiet hours, critical overrides, selection and Paper labels",()=>{
  const source={category:"WAIT",importance:"important",instrument:"BTC",source:"HELIX Paper Ledger",strategy:"HELIX",mode:"Paper",
    reason:"RISK_SPREAD",status:"RUNNING",when:"2026-01-01T00:00:00.000Z"};
  const event=parseEvent(source);
  assert.ok(event);
  const prefs={enabled:true,timezone:"Asia/Tbilisi",quiet:{start:"23:00",end:"07:00"},instruments:["BTC"]};
  assert.equal(notificationDecision(event,prefs,new Date("2026-01-01T01:00:00Z")),"defer");
  assert.equal(notificationDecision({...event,importance:"critical"},prefs,new Date("2026-01-01T01:00:00Z")),"send");
  assert.equal(notificationDecision({...event,instrument:"ETH"},prefs),"skip");
  assert.match(eventMessage(event,"ru"),/Paper · BTC/);
  assert.equal(parseEvent({...event,mode:"Test"}),null);
});

test("database rejects session replay, enforces two-sided linking and revokes credentials",async()=>{
  const login="select public.vc_telegram_login($1,$2,'en',$3,$4)";
  assert.equal(await scalar(login,[telegramA,"audit_one",digest("init-a"),digest("token-a")]),true);
  assert.equal(await scalar(login,[telegramA,"audit_one",digest("init-a"),digest("token-replay")]),false);
  assert.equal(await scalar(login,[telegramB,"audit_two",digest("init-b"),digest("token-b")]),true);
  await query("insert into public.vc_telegram_links (code_hash,telegram_id,session_hash,approved_owner) values($1,$2,$3,$4)",
    [digest("123"),telegramA,digest("token-a"),ownerA]);
  assert.equal(await scalar("select public.vc_telegram_link_finish($1,$2)",[telegramA,digest("token-b")]),false);
  assert.equal(await scalar("select public.vc_telegram_link_finish($1,$2)",[telegramA,digest("token-a")]),true);
  assert.equal(await scalar("select public.vc_telegram_link_finish($1,$2)",[telegramA,digest("token-a")]),false);
  assert.equal(await scalar("select public.vc_telegram_unlink($1)",[ownerB]),false);
  assert.equal(await scalar("select public.vc_telegram_unlink($1)",[ownerA]),true);
  assert.equal(await scalar("select count(*)::int from public.vc_telegram_sessions where telegram_id=$1",[telegramA]),0);
  assert.equal(await scalar("select count(*)::int from public.vc_telegram_sessions where telegram_id=$1",[telegramB]),1);
  await sql.exec("set role authenticated");
  await assert.rejects(query("select * from public.vc_telegram_identities"),/permission denied/);
  await assert.rejects(query("select public.vc_telegram_unlink($1)",[ownerB]),/permission denied/);
  await sql.exec("reset role");
});

test("wallet nonce is bound to Telegram session and can only be consumed once",async()=>{
  await query("insert into public.vc_telegram_wallet_challenges(nonce_hash,telegram_id,session_hash) values($1,$2,$3)",
    [digest("wallet"),telegramB,digest("token-b")]);
  const verify="select public.vc_telegram_wallet_verify($1,$2,$3,'0:test','-3')";
  assert.equal(await scalar(verify,[telegramA,digest("token-a"),digest("wallet")]),false);
  assert.equal(await scalar(verify,[telegramB,digest("token-b"),digest("wallet")]),true);
  assert.equal(await scalar(verify,[telegramB,digest("token-b"),digest("wallet")]),false);
});

test("Stars records, duplication, renewals, refunds and Web checkout are isolated",async()=>{
  await query("update public.vc_telegram_identities set owner_id=$2 where telegram_id=$1",[telegramA,ownerA]);
  await query("insert into public.vc_telegram_stars_invoices(id,owner_id,telegram_id,plan,amount,test) values($1,$2,$3,'PRO',499,false)",
    [invoice,ownerA,telegramA]);
  const check="select public.vc_telegram_stars_precheck($1,$2,$3,false)";
  assert.equal(await scalar(check,[invoice,telegramB,499]),false);
  assert.equal(await scalar(check,[invoice,telegramA,498]),false);
  assert.equal(await scalar(check,[invoice,telegramA,499]),true);
  await assert.rejects(query("insert into public.vc_billing_orders values($1,'created')",[ownerA]),/STARS_MEMBERSHIP_ACTIVE/);
  const record="select public.vc_telegram_stars_commit($1,$2,499,$3,$4,$5,$6,now(),now()+interval '30 days')";
  assert.equal(await scalar(record,[invoice,telegramA,true,"first",true,false]),"rejected");
  assert.equal(await scalar(record,[invoice,telegramA,false,"first",true,false]),"accepted");
  assert.equal(await scalar(record,[invoice,telegramA,false,"first",true,false]),"duplicate");
  assert.equal(await scalar(record,[invoice,telegramA,false,"renewal",false,false]),"accepted");
  assert.equal(await scalar("select plan_code from public.vc_telegram_active_stars where user_id=$1",[ownerA]),"PRO");
  assert.equal(await scalar("select plan_code from public.vc_telegram_active_stars where user_id=$1",[ownerB]),undefined);
  assert.equal(await scalar(record,[invoice,telegramA,false,"first",false,true]),"refunded");
  assert.equal(await scalar(record,[invoice,telegramA,false,"renewal",false,true]),"refunded");
  assert.equal(await scalar("select count(*)::int from public.vc_telegram_active_stars"),0);
  await query("insert into public.vc_billing_orders values($1,'created')",[ownerA]);
});

test("real Paper receipt hook deduplicates WAIT and publish requires editorial approval",async()=>{
  const run="cccccccc-cccc-4ccc-8ccc-cccccccccccc",post="dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  await query(`update public.vc_telegram_identities set bot_available=true,preferences='{"enabled":true}'
    where telegram_id=$1`,[telegramA]);
  await query("insert into public.vc_helix_paper_runs values ($1,$2,'BTC','PAUSED',now())",[run,ownerA]);
  await query("update public.vc_helix_paper_runs set status='RUNNING' where id=$1",[run]);
  for(const char of ["a","b"]){
    await query(`insert into public.vc_helix_paper_ticks values($1,$2,
      '{"mode":"FORWARD_PAPER_ONLY","action":"WAIT","reason":"PRICE_STALE"}','{"status":"RUNNING"}',now())`,[run,char.repeat(64)]);
  }
  assert.equal(await scalar("select count(*)::int from public.vc_telegram_jobs where kind='notification'"),2);
  await query(`insert into public.vc_telegram_editorial(id,category,title,body,sources,observed_at,fingerprint)
    values($1,'risk','Risk','Educational note','["https://www.bis.org/"]',now(),'one')`,[post]);
  const transition="select public.vc_telegram_channel_transition($1,$2,$3,now())";
  assert.equal(await scalar(transition,[post,ownerA,"schedule"]),"conflict");
  assert.equal(await scalar(transition,[post,ownerA,"approve"]),"ok");
  assert.equal(await scalar(transition,[post,ownerA,"schedule"]),"ok");
  assert.equal(await scalar(transition,[post,ownerA,"schedule"]),"ok");
  const [job]= (await query("select * from public.vc_telegram_claim('publication')")).rows;
  assert.equal(job.dedup_key,"channel:"+post);
  assert.equal(await scalar("select count(*)::int from public.vc_telegram_claim('publication')"),0);
  await query("update public.vc_telegram_jobs set lease_until=now()-interval '1 hour' where id=$1",[job.id]);
  await query("select public.vc_telegram_maintenance()");
  assert.equal(await scalar("select state from public.vc_telegram_jobs where id=$1",[job.id]),"uncertain");
});
