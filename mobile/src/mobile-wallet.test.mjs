import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeWalletView,walletAdmission} from './mobile-wallet.mjs';
const ready={version:'uhi-wallet-v1',state:'READY',available:0,held:2,executionEnabled:false};
test('zero is shown only when explicitly returned by server, uninitialized is not zero',()=>{assert.deepEqual(decodeWalletView(ready),{state:'ready',available:0,held:2,canSpend:false});assert.deepEqual(decodeWalletView({version:'uhi-wallet-v1',state:'NOT_INITIALIZED',executionEnabled:false}),{state:'not-initialized',available:null,held:null,canSpend:false});});
test('malformed, unknown and execution-capable receipts fail closed',()=>{for(const x of [null,{}, {...ready,available:-1},{...ready,held:1.5},{...ready,available:'0'},{...ready,executionEnabled:true},{...ready,actor:'foreign'},{...ready,state:'NOT_INITIALIZED'}])assert.equal(decodeWalletView(x),null);});
test('wallet admission is feature-flagged, active and authenticated',()=>{const verified={status:{state:'verified',ai:'authorized'}};assert.equal(walletAdmission(true,verified,true),true);assert.equal(walletAdmission(false,verified,true),false);assert.equal(walletAdmission(true,verified,false),false);assert.equal(walletAdmission(true,{status:{state:'verified',ai:'restricted'}},true),false);});
