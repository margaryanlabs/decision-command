import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=(file)=>readFileSync(new URL(file,import.meta.url),"utf8");
const sql=read("../docs/charts-release/sql-proposals/V196_EXPIRE_UNSENT_RESERVATIONS.sql");
const bridge=read("../src/lib/veto-charts-live-execution.server.ts");
const worker=read("../src/lib/veto-charts-exchange-recovery.server.ts");
const venues=read("../src/lib/veto-charts-spot-venues.server.ts");
const ui=read("../src/components/charts/veto-charts-live-trading-lab.tsx");

test("V196 expires only old unclaimed RESERVED, never in-flight DISPATCHING",()=>{
 assert.match(sql,/vc_live_expire_unclaimed_reservation/);
 assert.match(sql,/where owner_id=p_owner_id and client_order_id=p_client_order_id\s+for update/);
 assert.match(sql,/o\.state<>'RESERVED'/);
 assert.match(sql,/interval '2 minutes'/);
 assert.match(sql,/where id=o\.id and state='RESERVED'/);
 assert.match(sql,/return 'UNSENT_RESERVATION_EXPIRED'/);
 assert.doesNotMatch(sql,/DISPATCHING'\s*then/);
});
test("V196 private invoker function has no browser grants",()=>{
 assert.match(sql,/security invoker/);
 assert.match(sql,/revoke all on function public\.vc_live_expire_unclaimed_reservation/);
 assert.match(sql,/from public,anon,authenticated/);
 assert.match(sql,/to service_role/);
});
test("V196 user and passive recovery do not contact provider for provably UNSENT record",()=>{
 assert.match(bridge,/if\(order\.state==="RESERVED"\)/);
 assert.match(bridge,/db\(\)\.rpc\("vc_live_expire_unclaimed_reservation"/);
 assert.match(bridge,/NEVER_DISPATCHED_LOCALLY/);
 assert.match(bridge,/RESERVATION_AWAITING_DISPATCH_WINDOW/);
 const expires=bridge.indexOf("vc_live_expire_unclaimed_reservation");
 const provider=bridge.indexOf("await querySpotOrder",expires);
 assert.ok(expires>=0&&provider>expires);
 assert.match(worker,/reconcileChartsSpotIntent\(/);
 assert.match(worker,/\.eq\("mode","testnet"\)/);
 assert.doesNotMatch(worker,/submitSpotIocLimit\(/);
});
test("V196 provider order identity uses immutable IDs and rejects mismatched responses",()=>{
 assert.match(venues,/const knownExchangeId=intent\.exchangeOrderId\?\?null/);
 assert.match(venues,/orderId:knownExchangeId,origClientOrderId:clientOrderId/);
 assert.match(venues,/ordId:knownExchangeId/);
 assert.match(venues,/ORDER_ID_MISMATCH/);
 assert.match(venues,/EXCHANGE_ORDER_ID_MISMATCH/);
 assert.match(venues,/Number\.isSafeInteger\(rawExchangeId\)/);
 assert.match(bridge,/exchangeOrderId:typeof order\.exchange_order_id==="string"/);
});
test("V196 assisted quantity inputs require venue rules and preserve live guards",()=>{
 assert.match(ui,/r\.suggestion\.quantity/);
 assert.match(ui,/r\.suggestion\.limitPrice/);
 assert.match(bridge,/assessSpotVenueRules\(intent,rules,Date\.now\(\)\)/);
 assert.match(bridge,/assessSpotAvailableFunds\(intent,funds,Date\.now\(\)\)/);
 assert.match(bridge,/vc_live_claim_spot_dispatch/);
});
