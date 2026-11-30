import test from "node:test";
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
