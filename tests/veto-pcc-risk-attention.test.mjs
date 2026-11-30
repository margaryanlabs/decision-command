import test from "node:test";
import {stripTypeScriptTypes} from "node:module";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {paperRiskAttention,watchObservationOverdue} from "../src/domain/veto-pcc-risk-attention.ts";
test("risk counts are scoped to Paper and distinguish missing marks",()=>{
 const now=1800000000000;
 const base={status:"RUNNING",last_observed_at:new Date(now-1000).toISOString(),portfolio:{qty:1,lastPrice:100}};
 assert.deepEqual(paperRiskAttention([base,{...base,last_observed_at:null},{...base,status:"RISK_HALTED",portfolio:{qty:2,lastPrice:null}}],now),{halted:1,stale:1,unpriced:2});
 assert.deepEqual(paperRiskAttention([],now),{halted:0,stale:0,unpriced:0});
});
test("overdue does not evaluate or confirm a watch",()=>{
 const t=1800000000000,span=3600000;
 assert.equal(watchObservationOverdue("WATCHING",t,span,t+span+59999),false);
 assert.equal(watchObservationOverdue("WATCHING",t,span,t+span+60000),true);
 assert.equal(watchObservationOverdue("CONFIRMED",t,span,t+2*span),false);
 assert.equal(watchObservationOverdue("DATA_GAP",t,span,t+2*span),false);
 assert.equal(watchObservationOverdue("WATCHING",t,0,t+2*span),false);
});
test("validated last price preserved, notification identity rechecked",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 assert.match(read("src/domain/veto-charts-v129-paper-dock.ts"),/lastPrice:r\["last_price"\]===null\?null:Number/);
 const inbox=read("src/components/charts/veto-account-notification-inbox.tsx");
 assert.match(inbox,/before.data.user\?\.id!==ownerId/);
 assert.match(inbox,/after.data.user\?\.id!==ownerId/);
 assert.match(inbox,/generation.current\+\+;cancelled=true/);
 assert.match(inbox,/!unavailable && rows\?\.length/);
});

test("notification decoder rejects malformed or duplicate receipts rather than showing empty history",()=>{
 const source=readFileSync(new URL("../src/components/charts/veto-account-notification-inbox.tsx",import.meta.url),"utf8");
 const start=source.indexOf("const pageSize = 25;");
 const end=source.indexOf("export function VetoAccountNotificationInbox");
 assert.ok(start>=0&&end>start);
 // Isolate the actual decoder; the existing market/interval predicates are injected as bounded fixtures.
 const compiled=stripTypeScriptTypes(source.slice(start,end),{mode:"strip"});
 const decode=new Function("chartAlertMarket","chartAlertInterval","validChartAlertPrice",compiled+"\nreturn decodeNotifications;")(
  v=>v==="BTC",v=>v==="1h",v=>Number.isFinite(v)&&v>=1e-12&&v<=1e12);
 const row={id:"a",market:"BTC",timeframe:"1h",direction:"ABOVE",level:"100.5",price:"101",close_ms:"1800000000000",read_at:null,telegram_status:null};
 assert.deepEqual(decode([]),[]);
 assert.deepEqual(decode([row]),[{...row,level:100.5,price:101,close_ms:1800000000000}]);
 for(const bad of [null,{},[null],[row,row],Array.from({length:27},(_,i)=>({...row,id:String(i)})),
  ...[{id:""},{market:12},{timeframe:"invalid"},{direction:"SIDEWAYS"},{price:null},{price:""},{level:Infinity},{close_ms:8640000000000000},{close_ms:1.2},{read_at:"invalid"},{telegram_status:42}].map(change=>[{...row,...change}])])
  assert.equal(decode(bad),null);
 assert.match(source,/const decoded=error\?null:decodeNotifications\(data\)/);
 assert.match(source,/if\s*\(!decoded\)\s*throw new Error/);
 assert.doesNotMatch(source,/setPage\(data as Notification\[\]\)/);
 assert.match(source,/writing \|\| writeLock.current \|\| loadFailed/);
 assert.match(source,/writeLock.current=true;[\s\S]*?await withPaperReadDeadline/);
 assert.match(source,/if\(version===generation.current\)\{writeLock.current=false;setWriting\(false\);\}/);
});
