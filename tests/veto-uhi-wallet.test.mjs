import assert from "node:assert/strict";
import test from "node:test";
import {decodeUhiWallet,validWalletRequest} from "../src/domain/veto-uhi-wallet.ts";
test("missing wallet is distinct from zero balance",()=>{
 assert.deepEqual(decodeUhiWallet(null),{version:"uhi-wallet-v1",state:"NOT_INITIALIZED",executionEnabled:false});
 assert.deepEqual(decodeUhiWallet({available:0,held:0}),{version:"uhi-wallet-v1",state:"READY",available:0,held:0,executionEnabled:false});
});
test("wallet reflects held and available without granting execution",()=>{
 assert.deepEqual(decodeUhiWallet({available:70,held:30}),{version:"uhi-wallet-v1",state:"READY",available:70,held:30,executionEnabled:false});
});
test("malformed or unsafe balances fail closed",()=>{
 for(const v of [undefined,[],{}, {available:-1,held:0},{available:1.5,held:0},{available:"1",held:0},{available:2**53,held:0},{available:0,held:Infinity},{available:1,held:0,actor:"foreign"}])assert.equal(decodeUhiWallet(v),null);
});
test("wallet request cannot specify another actor or a grant",()=>{
 assert.equal(validWalletRequest({}),true);
 for(const v of [null,[],{actor:"other"},{credits:100},{plan:"PRO"},{action:"grant"}])assert.equal(validWalletRequest(v),false);
});
