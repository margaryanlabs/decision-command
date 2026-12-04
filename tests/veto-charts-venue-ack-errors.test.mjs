import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
 classifyBybitSpotCreateCode,classifyOkxSpotCreateCode
} from "../src/domain/veto-charts-spot-order-create-outcome.ts";

const src=path=>readFileSync(new URL(path,import.meta.url),"utf8");

test("Bybit confirms only zero response as ACK candidate",()=>{
 assert.equal(classifyBybitSpotCreateCode(0),"ACK_CANDIDATE");
 for(const code of [10001,10005,110003,110004,110007,110012,110017])
  assert.equal(classifyBybitSpotCreateCode(code),"REJECTED",String(code));
});
test("Bybit system timeout/duplicate and unknown errors MUST reconcile",()=>{
 for(const code of [10000,10006,10016,10019,110072,500000,429,undefined,
  null,"0","10000","NaN",{},[],Number.MAX_SAFE_INTEGER+1]){
  assert.equal(classifyBybitSpotCreateCode(code),"UNKNOWN",String(code));
 }
});
test("OKX top-level timeout and unlisted per-order errors are UNKNOWN",()=>{
 assert.equal(classifyOkxSpotCreateCode("0","0"),"ACK_CANDIDATE");
 for(const code of ["51008","51121"])
  assert.equal(classifyOkxSpotCreateCode("0",code),"REJECTED");
 for(const [top,order] of [["50004",undefined],["50004","0"],
   ["1","51008"],["0","50004"],["0","UNKNOWN"],
   ["0",undefined],[undefined,"0"],[0,0],["0","51100"]]){
  assert.equal(classifyOkxSpotCreateCode(top,order),"UNKNOWN",
   String(top)+" / "+String(order));
 }
});
test("venue adapters never silently accept missing or mismatched provider ID",()=>{
 const venue=src("../src/lib/veto-charts-spot-venues.server.ts");
 const bridge=src("../src/lib/veto-charts-live-execution.server.ts");
 assert.match(venue,/classifyBybitSpotCreateCode\(data\["retCode"\]\)/);
 assert.match(venue,/classifyOkxSpotCreateCode\(data\["code"\],row\?\.\["sCode"\]\)/);
 assert.match(venue,/row\?\.\["orderLinkId"\]!==clientOrderId\|\|!orderId/);
 assert.match(venue,/row\?\.\["clOrdId"\]!==clientOrderId\|\|!orderId/);
 assert.match(bridge,/if\(ack\.state==="UNKNOWN"\)/);
 assert.match(bridge,/SUBMISSION_UNKNOWN_RECONCILE_FIRST/);
 assert.match(bridge,/vc_live_claim_spot_dispatch/);
});
