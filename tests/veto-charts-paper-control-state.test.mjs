import test from "node:test";
import assert from "node:assert/strict";
import {
 canRequestPaperVirtualControl as canRequest,
 confirmPaperVirtualControl as confirm,
} from "../src/domain/veto-charts-paper-control-confirmation.ts";

const A="6b1d4f23-0b6a-4c2c-b0b3-21293dded302";
const B="76b3ac98-dffe-49bc-acd8-58461f0dfc9e";
const row=(id,status,public_observer=false)=>({id,status,public_observer});
const receipt=(id,status,mode="FORWARD_PAPER")=>({id,status,mode});

test("START without an existing run ID reaches server-side eligibility checks",()=>{
 assert.equal(canRequest("START",undefined,[]),true);
 assert.equal(canRequest("START",A,[]),false);
});
test("only verified private RUNNING bot permits PAUSE",()=>{
 assert.equal(canRequest("PAUSE",A,[row(A,"RUNNING")]),true);
 assert.equal(canRequest("PAUSE",A,[row(A,"PAUSED")]),false);
});
test("only verified private PAUSED bot permits RESUME",()=>{
 assert.equal(canRequest("RESUME",A,[row(A,"PAUSED")]),true);
 assert.equal(canRequest("RESUME",A,[row(A,"RUNNING")]),false);
});
test("risk-halted bot cannot be resumed or paused",()=>{
 for(const action of ["PAUSE","RESUME"])
  assert.equal(canRequest(action,A,[row(A,"RISK_HALTED")]),false);
});
test("unknown status does not silently become RESUME",()=>{
 for(const status of ["UNKNOWN","SUSPENDED","STOPPED","REVIEW_REQUIRED",""])
  assert.equal(canRequest("RESUME",A,[row(A,status)]),false);
});
test("public observer cannot receive personal control",()=>{
 for(const action of ["PAUSE","RESUME"])
  assert.equal(canRequest(action,A,[row(A,action==="PAUSE"?"RUNNING":"PAUSED",true)]),false);
});
test("a private bot owned by another account is not selected as target",()=>{
 assert.equal(canRequest("PAUSE",A,[row(B,"RUNNING")]),false);
 assert.equal(canRequest("RESUME",A,[row(B,"PAUSED")]),false);
});
test("a missing or malformed run ID is not a valid control target",()=>{
 for(const id of [undefined,"","../other","public:observer","A".repeat(129)])
  assert.equal(canRequest("PAUSE",id,[row(A,"RUNNING")]),false);
});
test("duplicate identity is never independently actionable",()=>{
 assert.equal(canRequest("PAUSE",A,[row(A,"RUNNING"),row(A,"RUNNING")]),false);
 assert.equal(canRequest("PAUSE",A,[row(A,"RUNNING"),row(A,"PAUSED")]),false);
 assert.equal(canRequest("RESUME",A,[row(A,"PAUSED"),row(A,"RISK_HALTED")]),false);
});
test("other owner runs do not prevent legitimate private action",()=>{
 assert.equal(canRequest("PAUSE",A,[row(A,"RUNNING"),row(B,"PAUSED")]),true);
});
test("valid START receipt needs fresh RUNNING owner ledger",()=>{
 assert.equal(confirm("START",receipt(A,"RUNNING"),[row(A,"RUNNING")]),A);
 assert.equal(confirm("START",receipt(A,"RUNNING"),[row(A,"PAUSED")]),null);
});
test("valid PAUSE/RESUME receipts require exact requested run ID",()=>{
 assert.equal(confirm("PAUSE",receipt(A,"PAUSED"),[row(A,"PAUSED")],A),A);
 assert.equal(confirm("RESUME",receipt(A,"RUNNING"),[row(A,"RUNNING")],A),A);
 for(const action of ["PAUSE","RESUME"]){
  const status=action==="PAUSE"?"PAUSED":"RUNNING";
  assert.equal(confirm(action,receipt(A,status),[row(A,status)],B),null);
 }
});
test("receipt cannot authenticate a public or different owner run",()=>{
 assert.equal(confirm("START",receipt(A,"RUNNING"),[row(A,"RUNNING",true)]),null);
 assert.equal(confirm("START",receipt(A,"RUNNING"),[row(B,"RUNNING")]),null);
});
test("missing private ledger cannot confirm a control response",()=>{
 for(const rows of [null,undefined,[]])
  assert.equal(confirm("START",receipt(A,"RUNNING"),rows),null);
});
test("invalid or backfilled receipt is never confirmation",()=>{
 for(const bad of [null,[],{},receipt(A,"PAUSED"),
  receipt(A,"RUNNING","BACKFILL"),{...receipt(A,"RUNNING"),id:"../other"}])
  assert.equal(confirm("START",bad,[row(A,"RUNNING")]),null);
});
test("two identical private rows cannot confirm a virtual START",()=>{
 assert.equal(confirm("START",receipt(A,"RUNNING"),
  [row(A,"RUNNING"),row(A,"RUNNING")]),null);
});
