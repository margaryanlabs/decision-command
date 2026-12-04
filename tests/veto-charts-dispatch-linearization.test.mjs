import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=(path)=>readFileSync(new URL(path,import.meta.url),"utf8");
const bridge=read("../src/lib/veto-charts-live-execution.server.ts");
const api=read("../src/routes/api.charts-live.ts");
const sql=read("../docs/charts-release/sql-proposals/V195_ATOMIC_SPOT_DISPATCH_CLAIM.sql");
const ui=read("../src/components/charts/veto-charts-live-trading-lab.tsx");

test("V195 dispatch claim executes after preflight and before exactly one exchange POST",()=>{
 const reserve=bridge.indexOf('db().rpc("vc_live_reserve_spot_order_v202"');
 const preflight=bridge.indexOf('assessSpotAvailableFunds(intent,funds,Date.now())');
 const claim=bridge.indexOf('db().rpc("vc_live_claim_spot_dispatch"');
 const order=bridge.indexOf('await submitSpotIocLimit(intent,checkedCredentials)');
 assert.ok(reserve>=0&&preflight>reserve&&claim>preflight&&order>claim,
  "reserve -> market and funds preflight -> DB dispatch claim -> exchange HTTP");
 assert.equal(bridge.match(/await submitSpotIocLimit\(/g)?.length,1,
  "single outbound order submission site");
 assert.match(bridge,/DISPATCH_CLAIM_UNKNOWN_RECONCILE/);
 assert.match(bridge,/PREFLIGHT_EXPIRED_AFTER_CLAIM/);
 assert.match(bridge,/clientOrderId:intent.clientOrderId/);
});
test("V195 locks the account against pause and validates key before dispatch",()=>{
 assert.match(sql,/vc_live_claim_spot_dispatch/);
 assert.match(sql,/from public\.vc_live_exchange_accounts[\s\S]*?for update;/);
 assert.match(sql,/ACCOUNT_PAUSED_OR_NOT_APPROVED/);
 assert.match(sql,/EXCHANGE_KEY_CHANGED/);
 assert.match(sql,/a\.credential_fingerprint<>p_credential_fingerprint/);
 assert.match(sql,/o\.state<>'RESERVED'/);
 assert.match(sql,/state='DISPATCHING'/);
 assert.match(sql,/security invoker/);
 assert.match(sql,/revoke all on function public\.vc_live_claim_spot_dispatch/);
 assert.match(sql,/to service_role/);
});
test("V195 post-claim state transitions accept ACK, unknown and rejection",()=>{
 assert.match(sql,/\('RESERVED','DISPATCHING','UNKNOWN','ACKNOWLEDGED'\)/);
 assert.match(sql,/\('RESERVED','DISPATCHING','UNKNOWN','ACKNOWLEDGED','OPEN'\)/);
 assert.match(sql,/PARTIALLY_FILLED_CANCELLED/);
 assert.match(bridge,/recordState\(ownerId,intent\.clientOrderId,"UNKNOWN"\)/);
 assert.match(bridge,/closeUnsentSpotReservation\(ownerId,intent\.clientOrderId\)/);
 assert.match(bridge,/recordState\(ownerId,clientOrderId,"REJECTED"\)/);
});
test("V195 keeps in-flight orders safely reconciliable and keys retained",()=>{
 const matches=bridge.match(/\["RESERVED","DISPATCHING","ACKNOWLEDGED","UNKNOWN","OPEN","PARTIALLY_FILLED"\]/g)??[];
 assert.ok(matches.length>=1,"existing-key rotation precheck blocks pending dispatch");
 assert.match(bridge,/vc_live_rotate_exchange_credentials/,
  "rotation must also recheck pending orders under an account row lock");
 assert.match(bridge,/vc_live_revoke_exchange_account/,
  "revocation is a separate atomic RPC, not an unlocked status update");
 assert.match(ui,/\["RESERVED","DISPATCHING","ACKNOWLEDGED","UNKNOWN","OPEN","PARTIALLY_FILLED"\]/);
 assert.match(ui,/orderHistory\.slice\(0,visibleOrders\)/);
 assert.match(ui,/reconcile\(order\.client_order_id,order\.account_id\)/);
});
test("V195 browser cannot submit real-money orders or enroll live keys",()=>{
 assert.match(api,/LIVE_CONNECTION_REQUIRES_SERVER_AUTHORITY/);
 assert.match(api,/LIVE_EXECUTION_REQUIRES_SERVER_AUTHORITY/);
 assert.match(api,/verifyVetoChartsUser/);
 assert.match(api,/sameOrigin\(request\)/);
});
