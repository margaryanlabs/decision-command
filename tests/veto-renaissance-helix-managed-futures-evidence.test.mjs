import test from "node:test";
import assert from "node:assert/strict";
import {parseManagedFuturesEvidence as parse,managedFuturesEvidenceState as status} from "../src/domain/veto-helix-managed-futures-evidence.ts";
const row={id:"12345678-1234-1234-1234-123456789abc",accountId:"87654321-1234-1234-1234-123456789abc",strategy:"HELIX",instrument:"BTCUSDT",action:"OPEN",side:"BUY",state:"UNKNOWN",filled:"0",orderId:null,updatedAt:"2026-12-08T00:00:00Z",fillVerifiedAt:null,realizedPnl:null,fees:null};
test("missing or malformed ledger is not a confirmed empty history",()=>{
 for(const v of [undefined,null,{},[null],[{...row,accountId:undefined}],[{...row,state:"DONE"}],[{...row,filled:"NaN"}],Array(101).fill(row),[row,row]])assert.equal(parse(v),null);
 assert.deepEqual(parse([]),[]);
 assert.equal(parse([row])[0].accountId,row.accountId);
});
test("unresolved dispatch requires reconciliation; acknowledgement does not imply fill",()=>{
 for(const state of ["UNKNOWN","DISPATCHING"])assert.equal(status(parse([{...row,state}])[0]),"RECONCILE");
 for(const state of ["QUEUED","CLAIMED","CHECKED","ACKNOWLEDGED","OPEN"])assert.equal(status(parse([{...row,state}])[0]),"IN_PROGRESS");
});
test("reported execution and verified fill receipt remain distinct",()=>{
 const filled={...row,state:"FILLED",filled:"0.01",orderId:"123"};
 assert.equal(status(parse([filled])[0]),"FILL_UNVERIFIED");
 assert.equal(status(parse([{...filled,fillVerifiedAt:row.updatedAt,realizedPnl:"-1.2",fees:{USDT:"0.12"}}])[0]),"FILL_RECEIPT");
 for(const bad of [{...filled,filled:"0"},{...filled,realizedPnl:"0"},{...filled,fillVerifiedAt:row.updatedAt},{...filled,fillVerifiedAt:row.updatedAt,realizedPnl:"0",fees:{}}])assert.equal(parse([bad]),null);
 assert.equal(status(parse([{...row,state:"CANCELLED"}])[0]),"TERMINAL_NO_FILL");
});
test("other strategy remains identifiable; no fabricated receipt or execution authority",()=>{
 const parsed=parse([{...row,strategy:"VELOCITY"}]);
 assert.equal(parsed[0].strategy,"VELOCITY");
 assert.equal(parsed[0].realizedPnl,null);
 assert.equal(parsed[0].fees,null);
 assert.equal(Object.hasOwn(parsed[0],"liveAuthorized"),false);
});
