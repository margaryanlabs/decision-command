import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
 PENDING_EXCHANGE_STATES,mergeExchangeLedgerForDisplay,
} from "../src/domain/veto-charts-pending-ledger.ts";

const read=path=>readFileSync(new URL(path,import.meta.url),"utf8");
const server=read("../src/lib/veto-charts-live-execution.server.ts");
const ui=read("../src/components/charts/veto-charts-live-trading-lab.tsx");
const order=(id,state="FILLED")=>({client_order_id:id,state});

test("V202 old UNKNOWN/DISPATCHING orders are never buried under recent fills",()=>{
 const pending=[order("veto_old_unknown_1","UNKNOWN"),order("veto_old_claim_2","DISPATCHING")];
 const recent=Array.from({length:75},(_,i)=>order(`veto_recent_${i}`));
 const display=mergeExchangeLedgerForDisplay(pending,recent,200);
 assert.equal(display.orders[0].client_order_id,"veto_old_unknown_1");
 assert.equal(display.orders[1].client_order_id,"veto_old_claim_2");
 assert.equal(display.orders.length,77);
 assert.equal(display.pendingHistoryTruncated,false);
 assert.equal(PENDING_EXCHANGE_STATES.includes("UNKNOWN"),true);
 assert.equal(PENDING_EXCHANGE_STATES.includes("PARTIALLY_FILLED"),true);
});

test("V202 recent and pending snapshots dedupe by immutable client order ID",()=>{
 const first=order("veto_abc_12345678","UNKNOWN");
 const duplicate=order("veto_abc_12345678","ACKNOWLEDGED");
 const displayed=mergeExchangeLedgerForDisplay([first],[duplicate,order("veto_abc_22345678")]);
 assert.equal(displayed.orders.length,2);
 assert.equal(displayed.orders[0],first,"earliest pending state must not be overwritten by stale recent");
});

test("V202 200-pending cap is visibly incomplete rather than a false all-clear",()=>{
 const pending=Array.from({length:200},(_,i)=>order(`veto_pending_${i}`,"UNKNOWN"));
 const r=mergeExchangeLedgerForDisplay(pending,[order("veto_veryrecent_1")]);
 assert.equal(r.orders.length,201);
 assert.equal(r.pendingHistoryTruncated,true);
 assert.deepEqual(mergeExchangeLedgerForDisplay([],[],0),{
  orders:[],pendingHistoryTruncated:true,
 });
});

test("V202 backend orders are explicitly owner scoped and UI can paginate",()=>{
 assert.match(server,/\.eq\("owner_id",ownerId\)\.eq\("mode","testnet"\)/);
 assert.match(server,/\.in\("state",\[\.\.\.PENDING_EXCHANGE_STATES\]\)/);
 assert.match(server,/\.limit\(200\)/);
 assert.match(server,/mergeExchangeLedgerForDisplay/);
 assert.doesNotMatch(server,/select\(".*encrypted_credentials.*"\)[\s\S]*?return \{ok:true,accounts:/);
 assert.match(ui,/orderHistory\.slice\(0,visibleOrders\)/);
 assert.match(ui,/setVisibleOrders\(n=>Math\.min\(n\+30,orderHistory\.length\)\)/);
 assert.match(ui,/pendingHistoryTruncated&&/);
 assert.match(ui,/role="alert"/);
});
