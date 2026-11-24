import test from "node:test";
import assert from "node:assert/strict";
import {settleCouncilGroup,unavailableCouncilRows} from "../src/domain/veto-council-source-group.ts";
test("successful group returns its own observations",async()=>{
  assert.deepEqual(await settleCouncilGroup(async()=>[1,2],[],100),[1,2]);
});
test("rejections and synchronous exceptions isolate the failed group",async()=>{
  const fallback=unavailableCouncilRows(["SEC_REVENUE","SEC_OP_MARGIN"],"SEC EDGAR");
  assert.deepEqual(await settleCouncilGroup(async()=>{throw Error("upstream");},fallback,100),fallback);
  assert.deepEqual(await settleCouncilGroup(()=>{throw Error("import");},fallback,100),fallback);
  assert.ok(fallback.every(r=>r.status==="UNAVAILABLE"&&r.value===null&&r.sourceUrl===null));
});
test("hung group has a deadline and preserves group identity",async()=>{
  const fallback=unavailableCouncilRows(["EQUITY_CLOSE"],"Twelve Data");
  assert.deepEqual(await settleCouncilGroup(()=>new Promise(()=>{}),fallback,5),fallback);
});
test("parallel groups finish independently in canonical input order",async()=>{
  let release;
  const waiting=new Promise(resolve=>{release=resolve;});
  const first=settleCouncilGroup(()=>waiting,"missing",1000);
  const second=settleCouncilGroup(async()=>{release("first");return "second";},"missing",1000);
  assert.deepEqual(await Promise.all([first,second]),["first","second"]);
});
