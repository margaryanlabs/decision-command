import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeWalletView,walletAdmission,currentWalletSnapshot,walletResponseView} from './mobile-wallet.mjs';
import {PROPOSED_AI_PLANS,PROPOSED_WELCOME,premiumPresentation,walletUsagePresentation} from './premium-experience.mjs';
const ready={version:'uhi-wallet-v1',state:'READY',available:0,held:2,executionEnabled:false};
test('zero is shown only when explicitly returned by server, uninitialized is not zero',()=>{assert.deepEqual(decodeWalletView(ready),{state:'ready',available:0,held:2,canSpend:false});assert.deepEqual(decodeWalletView({version:'uhi-wallet-v1',state:'NOT_INITIALIZED',executionEnabled:false}),{state:'not-initialized',available:null,held:null,canSpend:false});});
test('malformed, unknown and execution-capable receipts fail closed',()=>{for(const x of [null,{}, {...ready,available:-1},{...ready,held:1.5},{...ready,available:'0'},{...ready,executionEnabled:true},{...ready,actor:'foreign'},{...ready,state:'NOT_INITIALIZED'}])assert.equal(decodeWalletView(x),null);});
test('wallet admission is feature-flagged, active and authenticated',()=>{const verified={status:{state:'verified',ai:'authorized'}};assert.equal(walletAdmission(true,verified,true),true);assert.equal(walletAdmission(false,verified,true),false);assert.equal(walletAdmission(true,verified,false),false);assert.equal(walletAdmission(true,{status:{state:'verified',ai:'restricted'}},true),false);});

test('commercial comparison is opt-in build flag and verified active view only; no inferred AI entitlement',()=>{const identity={status:{state:'verified',membership:{state:'verified',tier:'PRO'},ai:'authorized'}},ctx={enabled:true,identity,active:true};const v=premiumPresentation(ctx);assert.equal(v.state,'PROPOSED_NOT_FOR_SALE');assert.equal(v.aiPlan,null);assert.equal(v.canPurchase,false);assert.equal(v.canChange,false);assert.equal(v.canStartTrial,false);assert.deepEqual(v.plans.map(p=>[p.tier,p.usd,p.monthlyCredits]),[['FREE',0,50],['PLUS',19,3000],['PRO',49,9000],['RESEARCH',199,35000]]);assert.deepEqual(v.welcome,{days:7,credits:100,noCard:true,after:'FREE'});for(const patch of [{enabled:false},{active:false},{identity:{status:{state:'signed-out'}}}])assert.equal(premiumPresentation({...ctx,...patch}),null)});
test('read-only balance does not imply usage, cap, trial, renewal or spending rights',()=>{const x=walletUsagePresentation(decodeWalletView(ready));assert.deepEqual(x,{available:0,held:2,usagePct:null,nearLimit:null,resetAt:null,trialEndsAt:null,canSpend:false});for(const v of [null,{state:'not-initialized'}, {state:'ready',available:100,held:0,canSpend:true}])assert.equal(walletUsagePresentation(v).available,null)});
test('proposal terms immutable and never mutated by selected plan',()=>{assert.equal(Object.isFrozen(PROPOSED_AI_PLANS),true);assert.equal(PROPOSED_AI_PLANS.every(Object.isFrozen),true);assert.equal(Object.isFrozen(PROPOSED_WELCOME),true)});

test('wallet snapshots are suppressed synchronously when the owner epoch changes',()=>{
 const view=decodeWalletView(ready),snapshot={epoch:3,view};
 assert.deepEqual(currentWalletSnapshot(snapshot,3,true),view);
 for(const [epoch,admitted] of [[4,true],[3,false],[null,true]])assert.equal(currentWalletSnapshot(snapshot,epoch,admitted),null);
 assert.equal(currentWalletSnapshot(null,3,true),null);
});
test('wallet read distinguishes busy and closed without granting execution',()=>{
 assert.deepEqual(walletResponseView({state:'busy'}),{state:'busy'});
 assert.deepEqual(walletResponseView({state:'wallet-closed'}),{state:'closed'});
 assert.deepEqual(walletResponseView({state:'received',data:ready}),decodeWalletView(ready));
 assert.deepEqual(walletResponseView({state:'received',data:{...ready,executionEnabled:true}}),{state:'unavailable'});
});
