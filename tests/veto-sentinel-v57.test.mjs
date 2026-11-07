import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {SentinelEngine,parseSentinelTrade,parseSentinelBook} from
  "../services/veto_sentinel/engine.mjs";
import {createSentinelStore} from "../services/veto_sentinel/store.mjs";
import {createTelegramNotifier,notificationEligible} from
  "../services/veto_sentinel/telegram.mjs";
import {createSentinelRunner} from "../services/veto_sentinel/worker.mjs";
import {parseSentinelReceipt,parseSentinelPublicEvents} from
  "../src/domain/veto-sentinel-public.ts";
const NOW=1_800_000_000_000;
const trade=(over={})=>({coin:"BTC",side:"B",px:"100000",sz:"15",time:NOW-1000,tid:123, ...over});
const book=(time=NOW-1000,over={})=>({
  coin:"BTC",time,levels:[
    [{px:"100",sz:"4000"},{px:"99",sz:"3000"}],
    [{px:"101",sz:"1500"},{px:"102",sz:"300"}],
  ],...over,
});
const file=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");

test("V57 major prints reject future, delayed, snapshot and duplicate trades",()=>{
 const engine=new SentinelEngine({now:()=>NOW});
 assert.equal(engine.onTrades([trade()],"BTC",{snapshot:true}).length,0);
 const fresh=engine.onTrades([trade()],"BTC");
 assert.equal(fresh.length,1);
 assert.equal(fresh[0].side,"B");assert.equal(fresh[0].venue,"Hyperliquid");
 assert.match(fresh[0].event_id,/^[0-9a-f]{64}$/);
 assert.equal(engine.onTrades([trade()],"BTC").length,0);
 assert.equal(engine.onTrades([trade({time:NOW-10_000,tid:456})],"BTC").length,0);
 assert.equal(engine.onTrades([trade({time:NOW+4_000,tid:456})],"BTC").length,0);
 assert.equal(engine.onTrades([trade({coin:"ETH",tid:7})],"BTC").length,0);
 assert.equal(engine.onTrades([trade({px:"Infinity",tid:8})],"BTC").length,0);
 assert.equal(engine.onTrades([trade({side:"Z",tid:9})],"BTC").length,0);
 assert.equal(parseSentinelTrade(trade({sz:"0.1"}),"BTC",NOW),null);
 assert.equal(parseSentinelTrade(trade({tid:-1}),"BTC",NOW),null);
 assert.equal(engine.onTrades([trade({tid:987,sz:"30"})],"BTC").length,0,
  "large trade flood is rate-limited per side");
});
test("V57 resting-book pressure needs valid source, 3 distinct consecutive L2 snapshots",()=>{
 const e=new SentinelEngine({now:()=>NOW});
 assert.equal(parseSentinelBook(book(NOW-20_000),"BTC",NOW),null);
 assert.equal(parseSentinelBook(book(NOW-1000,{levels:[book().levels[0],book().levels[0]]}),"BTC",NOW),null);
 assert.equal(e.onBook(book(NOW-900),"BTC").length,0);
 assert.equal(e.onBook(book(NOW-900),"BTC").length,0,"same exchange timestamp is not 2 signals");
 assert.equal(e.onBook(book(NOW-800),"BTC").length,0);
 const out=e.onBook(book(NOW-700),"BTC");
 assert.equal(out.length,1);
 assert.equal(out[0].kind,"SUSTAINED_BOOK_IMBALANCE");
 assert.equal(out[0].side,"B");
 assert.equal(e.onBook(book(NOW-600),"BTC").length,0,"book cooldown");
 e.resetVenue("BTC");
 assert.equal(e.onBook(book(NOW-500),"BTC").length,0,"reconnect cannot retain book proof");
});
test("V57 public heartbeat is not LIVE on old/replayed source; event receipt scoped",()=>{
 const receipt=(over={})=>({
  symbol:"BTC",venue:"Hyperliquid",source_channel:"L2_BOOK",
  source_rule:"FRESH_EXCHANGE_L2_TIME_ONLY",trading_authorized:false,
  state:"OBSERVING",checked_at:new Date(NOW-500).toISOString(),
  last_message_at:new Date(NOW-600).toISOString(),...over,
 });
 assert.equal(parseSentinelReceipt(receipt(),"BTC",NOW).status,"OBSERVING");
 assert.equal(parseSentinelReceipt(receipt({symbol:"ETH"}),"BTC",NOW).status,"UNAVAILABLE");
 assert.equal(parseSentinelReceipt(receipt({trading_authorized:true}),"BTC",NOW).status,"UNAVAILABLE");
 assert.equal(parseSentinelReceipt(receipt({last_message_at:new Date(NOW-60_000).toISOString()}),"BTC",NOW).status,"DEGRADED");
 assert.equal(parseSentinelReceipt(receipt({checked_at:new Date(NOW-60_000).toISOString()}),"BTC",NOW).status,"UNAVAILABLE");
 const ev=parseSentinelTrade(trade(),"BTC",NOW);
 const row={...ev,price:String(ev.price),quote_notional:String(ev.quote_notional)};
 assert.equal(parseSentinelPublicEvents([row],"BTC",NOW).length,1);
 assert.equal(parseSentinelPublicEvents([row],"ETH",NOW).length,0);
 assert.equal(parseSentinelPublicEvents([{...row,source_time:new Date(NOW-500_000).toISOString()}],"BTC",NOW).length,0);
 assert.equal(parseSentinelPublicEvents([row,row],"BTC",NOW).length,0,"duplicated journal receipts refused");
});
test("V57 server keys stay in backend only; persistence returns seen/unseen and cannot notify before persistence",async()=>{
 const writes=[];
 const fakeFetch=async(url,options)=>{
  writes.push({url,method:options.method,headers:options.headers,body:options.body});
  if(options.method==="POST"&&url.includes("veto_sentinel_events"))
   return Response.json([JSON.parse(options.body)]);
  return Response.json([]);
 };
 const db=createSentinelStore({
  url:"https://example-123.supabase.co",key:"a".repeat(32),fetchImpl:fakeFetch,now:()=>NOW,
 });
 const event=parseSentinelTrade(trade(),"BTC",NOW);
 assert.equal(await db.append(event,{notify:false}),true);
 assert.match(writes[0].url,/\/rest\/v1\/veto_sentinel_events/);
 assert.equal(JSON.parse(writes[0].body).delivery_state,"DISABLED");
 assert.throws(()=>createSentinelStore({url:"http://evil.com",key:"a".repeat(32)}));
 assert.throws(()=>createSentinelStore({url:"https://evil.example",key:"a".repeat(32)}));
 assert.equal(createTelegramNotifier({}),null,"no chat consent => no notifier");
 assert.equal(notificationEligible(event),false,"1.5m print doesn't auto-send");
 assert.equal(notificationEligible({...event,quote_notional:2_100_000}),true);
 assert.ok(!file("src/components/charts/veto-sentinel-journal.tsx").includes("SERVICE_ROLE_KEY"));
 const migration=file("supabase/migrations/20261107093000_veto_sentinel_public_market_journal.sql");
 assert.match(migration,/enable row level security/);
 assert.match(migration,/revoke all on table public\.veto_sentinel_events/);
 assert.match(migration,/to service_role/);
});
test("V57 isolated runner has own WebSocket, resets on disconnect and never uses browser-local Watches",async()=>{
 let socket;
 class MockSocket{
  listeners=new Map();messages=[];constructor(url){assert.equal(url,"wss://api.hyperliquid.xyz/ws");socket=this;}
  addEventListener(type,handler){this.listeners.set(type,handler)}
  send(msg){this.messages.push(JSON.parse(msg))}
  emit(type,payload){this.listeners.get(type)?.(payload)}
  close(){this.emit("close",{})}
 }
 const stored=[],heartbeat=[];
 const db={
  append:async e=>{stored.push(e);return true;},
  heartbeat:async(...args)=>{heartbeat.push(args)},
  pending:async()=>[],delivery:async()=>[],prune:async()=>[],
 };
 const runner=createSentinelRunner({store:db,WebSocketImpl:MockSocket,
  now:()=>NOW,delay:()=>null});
 runner.start();
 assert.equal(runner.health().state,"DEGRADED");
 socket.emit("open",{});
 assert.equal(socket.messages.length,6);
 for(const symbol of ["BTC","ETH","SOL"]){
  const b=book(NOW-1000,{coin:symbol});
  socket.emit("message",{data:JSON.stringify({channel:"l2Book",data:b})});
 }
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(runner.health().state,"OBSERVING");
 socket.emit("message",{data:JSON.stringify({channel:"trades",
  isSnapshot:true,data:[trade()]})});
 assert.equal(stored.length,0,"historical subscription ack not a new print");
 socket.emit("message",{data:JSON.stringify({channel:"trades",data:[trade()]})});
 await runner.flush();
 assert.equal(stored.length,1);
 socket.emit("close",{});
 assert.equal(runner.health().state,"DEGRADED");
 runner.stop();
});
