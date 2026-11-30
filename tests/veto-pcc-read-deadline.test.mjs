import test from "node:test";
import assert from "node:assert/strict";
import {withPccReadDeadline} from "../src/domain/veto-pcc-read-deadline.ts";
test("returns successful read",async()=>assert.equal(await withPccReadDeadline(async()=>42,1000),42));
test("rejects invalid deadline",async()=>assert.rejects(withPccReadDeadline(async()=>1,0),/PCC_DEADLINE_INVALID/));
test("pre-aborted parent never calls read",async()=>{
 const parent=new AbortController();parent.abort();let calls=0;
 await assert.rejects(withPccReadDeadline(async()=>++calls,1000,parent.signal),/PCC_READ_CANCELLED/);assert.equal(calls,0);
});
test("deadline aborts transport even if it never settles",async()=>{
 let signal;
 await assert.rejects(withPccReadDeadline(s=>{signal=s;return new Promise(()=>{});},15),/PCC_READ_TIMEOUT/);
 assert.equal(signal.aborted,true);
});
test("parent abort rejects pending read",async()=>{
 const parent=new AbortController();let signal;
 const pending=withPccReadDeadline(s=>{signal=s;return new Promise(()=>{});},1000,parent.signal);
 await Promise.resolve();parent.abort();await assert.rejects(pending,/PCC_READ_CANCELLED/);assert.equal(signal.aborted,true);
});
test("provider errors remain errors",async()=>assert.rejects(withPccReadDeadline(async()=>{throw Error("provider");},1000),/provider/));
test("settled read removes parent cancellation listener",async()=>{
 const parent=new AbortController();let signal;
 await withPccReadDeadline(async s=>{signal=s;return true;},1000,parent.signal);
 parent.abort();assert.equal(signal.aborted,false);
});
