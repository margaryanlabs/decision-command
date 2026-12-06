import assert from "node:assert/strict";
import test from "node:test";
import {readWalletView,UHI_MODE_PREVIEW,UHI_DEPTH_PREVIEW} from "../src/domain/veto-uhi-wallet-view.ts";
const ready={version:"uhi-wallet-v1",state:"READY",available:0,held:15,executionEnabled:false};
test("verified zero remains zero, held stays separate",()=>assert.deepEqual(readWalletView(ready),ready));
test("uninitialized does not create a balance",()=>assert.deepEqual(readWalletView({version:"uhi-wallet-v1",state:"NOT_INITIALIZED",executionEnabled:false}),{version:"uhi-wallet-v1",state:"NOT_INITIALIZED",executionEnabled:false}));
test("reject execution claims and malformed or foreign data",()=>{
 for(const v of [null,{}, {...ready,executionEnabled:true},{...ready,available:-1},{...ready,held:"15"},{...ready,actor:"foreign"},{...ready,version:"other"},{...ready,state:"NOT_INITIALIZED"}])assert.equal(readWalletView(v),null);
});
test("preview labels preserve approved family and depth names",()=>{
 assert.deepEqual(UHI_MODE_PREVIEW,["Pulse","Core","Apex","Sigma"]);
 assert.deepEqual(UHI_DEPTH_PREVIEW,["Auto","Instant","Medium","High","Extra High","Max"]);
});
