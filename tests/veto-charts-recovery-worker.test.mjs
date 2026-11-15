import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=(file)=>readFileSync(new URL(file,import.meta.url),"utf8");
const worker=read("../src/lib/veto-charts-exchange-recovery.server.ts");
const route=read("../src/routes/api.charts-exchange-recovery.ts");
const bridge=read("../src/lib/veto-charts-live-execution.server.ts");

test("passive recovery is restricted to previously recorded TESTNET spot orders",()=>{
 assert.match(worker,/\.eq\("mode","testnet"\)/);
 assert.match(worker,/\.in\("state",\[\.\.\.RECOVERY_STATES\]\)/);
 assert.match(worker,/DISPATCHING/);
 assert.match(worker,/\.limit\(3\)/);
 assert.match(worker,/\.lt\("created_at",new Date\(Date\.now\(\)-15_000\)\.toISOString\(\)\)/);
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
