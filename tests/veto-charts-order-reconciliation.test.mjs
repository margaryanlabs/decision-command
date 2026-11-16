import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {normalizeSpotOrderProgress} from "../src/domain/veto-charts-spot-order-state.ts";

const outcome=(state,quantity)=>normalizeSpotOrderProgress(state,quantity);

test("IOC cancellation with nonzero executed quantity is terminal and preserves inventory",()=>{
 for(const providerState of [
  "EXPIRED","EXPIRED_IN_MATCH","CANCELED","Cancelled","canceled",
  "PartiallyFilledCanceled","PartiallyFilledCancelled",
  "PartillyFilledCancelled","PartillyFilledCanceled",
 ]){
  const status=outcome(providerState,"0.0002");
  assert.equal(status.state,"PARTIALLY_FILLED_CANCELLED",providerState);
  assert.equal(status.terminal,true,providerState);
  assert.equal(status.executedQuantity,"0.0002",providerState);
 }
});
test("IOC zero-fill cancellation is terminal with no inventory change",()=>{
 const result=outcome("canceled","0");
 assert.deepEqual(result,{state:"CANCELLED",terminal:true,executedQuantity:"0"});
});
test("Bybit/OKX/Binance active and final status variants",()=>{
 assert.equal(outcome("live","0").state,"OPEN");
 assert.equal(outcome("NEW","0").state,"OPEN");
 assert.equal(outcome("PartiallyFilled","0.001").state,"PARTIALLY_FILLED");
 assert.equal(outcome("partially_filled","0.001").terminal,false);
 assert.equal(outcome("FILLED","0.001").terminal,true);
 assert.equal(outcome("Filled","0").state,"UNKNOWN");
 assert.equal(outcome("REJECTED","0").state,"REJECTED");
 assert.equal(outcome("Rejected","0.002").state,"PARTIALLY_FILLED_CANCELLED");
});
test("fail closed on absent, scientific, negative and invalid fill quantities",()=>{
 for(const v of [undefined,null,1,"","NaN","Infinity","-1","1e-6"]){
  const result=outcome("Filled",v);
  assert.deepEqual(result,{state:"UNKNOWN",terminal:false,executedQuantity:null},String(v));
 }
 assert.equal(outcome("UNEXPECTED","0.002").state,"UNKNOWN");
});
test("venue implementation uses both Bybit realtime and history and owner ledger atomic RPC",()=>{
 const venue=readFileSync(new URL("../src/lib/veto-charts-spot-venues.server.ts",import.meta.url),"utf8");
 const ledger=readFileSync(new URL("../src/lib/veto-charts-live-execution.server.ts",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../src/components/charts/veto-charts-live-trading-lab.tsx",import.meta.url),"utf8");
 const migration=readFileSync(new URL("../docs/charts-release/sql-proposals/V194_SPOT_RECONCILIATION_ATOMIC.sql",import.meta.url),"utf8");
 assert.match(venue,/normalizeSpotOrderProgress\(/);
 assert.match(venue,/\/v5\/order\/realtime/);
 assert.match(venue,/\/v5\/order\/history/);
 assert.match(ledger,/vc_live_apply_order_observation/);
 const revoke=readFileSync(new URL("../docs/charts-release/sql-proposals/V199_ATOMIC_EXCHANGE_KEY_REVOCATION.sql",import.meta.url),"utf8");
 assert.match(revoke,/RECONCILE_BEFORE_KEY_ERASURE/);
 assert.match(migration,/set state=p_state/);
 assert.match(ui,/PERSISTENT EXECUTION LEDGER/);
 assert.match(ui,/orderHistory\.slice/);
 assert.match(migration,/ALREADY_TERMINAL/);
 assert.match(migration,/FILL_REGRESSION/);
 assert.match(migration,/EXCHANGE_ORDER_ID_MISMATCH/);
});

test("V194 reconnect and emergency pause prevent key loss while executions are uncertain",()=>{
 const ledger=readFileSync(new URL("../src/lib/veto-charts-live-execution.server.ts",import.meta.url),"utf8");
 const api=readFileSync(new URL("../src/routes/api.charts-live.ts",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../src/components/charts/veto-charts-live-trading-lab.tsx",import.meta.url),"utf8");
 const revoke=readFileSync(new URL("../docs/charts-release/sql-proposals/V199_ATOMIC_EXCHANGE_KEY_REVOCATION.sql",import.meta.url),"utf8");
 assert.match(ledger,/CONNECTION_CHANGED_OR_VAULT_UNAVAILABLE/);
 assert.match(ledger,/vc_live_rotate_exchange_credentials/);
 assert.match(ledger,/p_expected_updated_at:existing\.data\.updated_at/);
 assert.match(ledger,/vc_live_revoke_exchange_account/);
 assert.match(revoke,/RECONCILE_BEFORE_KEY_ERASURE/);
 assert.match(revoke,/encrypted_credentials=null/);
 assert.match(ledger,/current\.credential_fingerprint===account\.credential_fingerprint/);
 assert.match(api,/LIVE_CONNECTION_REQUIRES_SERVER_AUTHORITY/);
 assert.match(api,/LIVE_EXECUTION_REQUIRES_SERVER_AUTHORITY/);
 assert.match(ui,/orderHistory\.slice/);
 assert.match(ui,/onClick=\{\(\)=>reconcile\(order\.client_order_id,order\.account_id\)\}/);
});
