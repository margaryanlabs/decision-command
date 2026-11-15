import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {spotRecoveryPage} from "../src/domain/veto-charts-spot-recovery-schedule.ts";

const read=(file)=>readFileSync(new URL(file,import.meta.url),"utf8");
const worker=read("../src/lib/veto-charts-exchange-recovery.server.ts");
const route=read("../src/routes/api.charts-exchange-recovery.ts");
const bridge=read("../src/lib/veto-charts-live-execution.server.ts");

test("passive recovery is restricted to previously recorded TESTNET spot orders",()=>{
 assert.match(worker,/\.eq\("mode","testnet"\)/);
 assert.match(worker,/\.in\("state",\[\.\.\.RECOVERY_STATES\]\)/);
 assert.match(worker,/DISPATCHING/);
 assert.match(worker,/\.range\(page\.from,page\.to\)/);
 assert.match(worker,/\.lt\("created_at",cutoff\)/);
 assert.match(worker,/spotRecoveryPage\(count,now\)/);
 assert.match(worker,/count:"exact",head:true/);
 assert.match(worker,/reconcileChartsSpotIntent\(/);
 assert.doesNotMatch(worker,/(submitSpotIocLimit|createSpotOrder|cancelSpotOrder|exchangeOrderCreate)\(/);
});
test("passive recovery requires server-only secret with constant-time comparison",()=>{
 assert.match(route,/VETO_CHARTS_EXCHANGE_RECOVERY_TOKEN/);
 assert.match(route,/VETO_CHARTS_EXCHANGE_RECOVERY_ENABLED/);
 assert.match(route,/timingSafeEqual\(/);
 assert.match(route,/createHash\("sha256"\)/);
 assert.match(route,/header\.startsWith\("Bearer "\)/);
 assert.match(route,/header\.length>300/);
 assert.match(route,/request\.headers\.has\("origin"\)/);
 assert.match(route,/new URL\(request\.url\)\.protocol!=="https:"/);
 assert.match(route,/recoverPendingTestnetSpotOrders\(/);
 assert.doesNotMatch(route,/verifyVetoChartsUser|submitChartsSpotIntent|connectChartsExchange/);
});
test("recovery always queries provider status and does not automatically resubmit",()=>{
 assert.match(bridge,/await querySpotOrder\(/);
 assert.match(bridge,/exchangeOrderId:typeof order\.exchange_order_id==="string"/);
 assert.match(bridge,/order\.exchange_order_id:null,/);
 const start=bridge.indexOf("export async function reconcileChartsSpotIntent(");
 assert.ok(start>0);
 const reconcile=bridge.slice(start);
 assert.doesNotMatch(reconcile,/submitSpotIocLimit\(/);
 assert.doesNotMatch(reconcile,/vc_live_reserve_spot_order/);
 assert.doesNotMatch(reconcile,/vc_live_claim_spot_dispatch/);
});

test("V202 passive recovery never chooses more than three TESTNET lookups",()=>{
 for(const count of [1,2,3,4,5,7,61,202,999]){
  for(const cadence of [15_000,60_000,300_000]){
   for(let n=0;n<100;n++){
    const page=spotRecoveryPage(count,1_800_000_000_000+n*cadence);
    assert.ok(page&&page.from>=0&&page.to<count);
    assert.ok(page.to-page.from+1<=3);
   }
  }
 }
 for(const bad of [-1,Number.NaN,Number.POSITIVE_INFINITY,1.5]){
  assert.equal(spotRecoveryPage(bad,Date.now()),null);
 }
 assert.equal(spotRecoveryPage(0,Date.now()),null);
});

test("V202 rotation reduces starvation under both 1-minute and 5-minute cron cadence",()=>{
 // A simple tick % numberOfPages would repeatedly select the same page for
 // 4 pages when called once per minute; the phase spread must not do that.
 for(const cadence of [15_000,60_000,300_000]){
  for(const count of [4,7,61,202,999]){
   const pages=Math.ceil(count/3),seen=new Set();
   for(let n=0;n<pages*12;n++){
    const page=spotRecoveryPage(count,1_800_000_000_000+n*cadence);
    for(let id=page.from;id<=page.to;id++)seen.add(id);
   }
   assert.equal(seen.size,count,`cadence ${cadence}, pending orders ${count}`);
  }
 }
});

test("V202 passive worker remains observe-only and fails closed on invalid count",()=>{
 assert.match(worker,/if\(countError\|\|typeof count!=="number"/);
 assert.match(worker,/RECOVERY_QUERY_FAILED/);
 assert.match(worker,/\.eq\("mode","testnet"\)/);
 assert.doesNotMatch(worker,/submitSpotIocLimit\(/);
 assert.doesNotMatch(worker,/cancelSpotOrder\(/);
});
