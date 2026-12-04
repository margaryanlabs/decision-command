import {test} from 'node:test';
import assert from 'node:assert/strict';
import {copilotResearchView} from './copilot-research-view.mjs';
const now=1800000000000,reference={},reply={answer:'Research',mode:'RULE_BASED',evidence:[{tool:'market',payload:{}},{tool:'challenge',payload:{}},{tool:'memory',payload:{}}]};
const scope={venue:'hyperliquid',market_type:'perp',quote:'USD',replay:false,instrument:'BTC',base:'BTC',anchor_close_ms:now-100};
const snapshot={reply,financialReference:reference,archived:false,evidenceId:'receipt',observedMs:now-1000};
const base={scope,mode:'FOLLOW',market:{snapshotEpoch:2,snapshots:{BTCUSDT:snapshot}},reference,epoch:2,authorized:true,now};
const facts={decision:'WAIT',receiptId:'receipt',observedMs:now-1000,receivedMs:now-50,availableMs:now-500};
const validators={financial:()=>facts,scenario:()=>({}),book:()=>({id:'book'}),checkpoint:()=>({active:1})};
test('separate research snapshot preserves validated book, checkpoint and risk not evaluated',()=>{
 const v=copilotResearchView(base,validators);assert.equal(v.asset,'BTCUSDT');assert.equal(v.book.id,'book');assert.equal(v.checkpoint.active,1);assert.equal(v.risk,'NOT_EVALUATED');
});
test('foreign owner, future research in PIN, missing receipts or authority fail closed',()=>{
 for(const change of [{epoch:3},{authorized:false},{mode:'PIN'},{mode:'INDEPENDENT'},{reference:{}},{scope:{...scope,instrument:'ETH'}},{now:now-100}])assert.equal(copilotResearchView({...base,...change},validators),null);
 assert.equal(copilotResearchView(base,{...validators,financial:()=>null}),null);
 assert.equal(copilotResearchView({...base,mode:'PIN',scope:{...scope,anchor_close_ms:now}},validators).asset,'BTCUSDT');
});
test('unavailable scenario or checkpoint never manufactures risk or memory result',()=>{
 const v=copilotResearchView(base,{...validators,scenario:()=>null,checkpoint:()=>null});assert.equal(v.book,null);assert.equal(v.checkpoint,null);assert.equal(v.risk,'UNAVAILABLE');
});

test('decoded reply has no top-level decision or authority; financial validator is authoritative',()=>{
 assert.equal(copilotResearchView(base,validators).asset,'BTCUSDT');
 for(const patch of [{decision:'BUY'},{grants_execution_authority:true}]){
  const market={...base.market,snapshots:{BTCUSDT:{...snapshot,reply:{...reply,...patch}}}};
  assert.equal(copilotResearchView({...base,market},validators),null);
 }
 assert.equal(copilotResearchView(base,{...validators,financial:()=>({...facts,decision:'BUY'})}),null);
});
