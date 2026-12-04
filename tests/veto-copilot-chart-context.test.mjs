import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectCopilotContext,copilotReferenceRequest,currentCopilotPoint} from '../src/domain/veto-copilot-chart-context.mjs';
function cases(check){
  const t=1800000000000, market={coin:"BTC",base:"BTC",quote:"USD",kind:"perp",venue:"Hyperliquid"};
  const candle={openTime:t-3600000,closeTime:t-1,open:100,high:110,low:90,close:105,volume:1000};
  const source="Hyperliquid/candleSnapshot";
  const obj={id:"level",symbol:"BTC",interval:"4h",source,asOf:t,confirmedAt:t-1,price:100,kind:"support_zone",state:"ACTIVE",anchors:[{time:t-1,confirmedAt:t-1,price:100}],candleRefs:[t-1],evidenceRefs:["candle:BTC:4h"]};
  const context={symbol:"BTC",interval:"4h",asOf:t,replaying:false,result:{status:"READY",lastCloseTime:t-1,rows:[candle]},objects:[obj],selectedObjectId:"level"};
  const go=(c=context,m=market,s=source,f=null)=>projectCopilotContext(c,m,s,f,"slice1");
  const a=go();check(a.status==="READY_LOCAL"&&a.scope.timeframe==="4h"&&a.scope.instrument==="BTC","exact chart identity");
  check(copilotReferenceRequest(a,false)===null,"explicit consent");
  const remote=copilotReferenceRequest(a,true);check(remote.intent==="REFERENCE"&&!Object.hasOwn(remote,"focus"),"reference projection");
  check(go({...context,replaying:true}).remote==="REPLAY_BLOCKED"&&copilotReferenceRequest(go({...context,replaying:true}),true)===null,"replay local only");
  check(go(context,{...market,base:"ETH"}).status==="UNSUPPORTED_MARKET","no symbol fallback");
  check(go(context,market,"Binance/klines").status==="UNSUPPORTED_MARKET","source mismatch");
  check(go({...context,asOf:t+1}).status==="UNVERIFIED_SLICE","wrong cutoff");
  check(go({...context,result:{...context.result,status:"STALE"}}).status==="UNVERIFIED_SLICE","stale");
  const b=go(context,market,source,{kind:"CANDLE",closeTime:t-1});check(b.focus?.close===105&&Object.isFrozen(b.focus),"candle selection");
  check(copilotReferenceRequest(b,true)===null,"point candle cannot call remote reference");
  check(go(context,market,source,{kind:"CANDLE",closeTime:t+1}).status==="INVALID_SELECTION","future candle");
  const c=go(context,market,source,{kind:"OBJECT",id:"level"});check(c.focus?.price===100&&Object.isFrozen(c.focus.anchors[0]),"object projection");
  check(!Object.hasOwn(copilotReferenceRequest(c,true),"focus"),"object excluded from request");
  check(go({...context,selectedObjectId:null},market,source,{kind:"OBJECT",id:"level"}).status==="INVALID_SELECTION","stale focus");
  check(go({...context,objects:[{...obj,confirmedAt:t+1}]},market,source,{kind:"OBJECT",id:"level"}).status==="INVALID_SELECTION","future evidence");
  check(go({...context,objects:[{...obj,candleRefs:[t+1]}]},market,source,{kind:"OBJECT",id:"level"}).status==="INVALID_SELECTION","foreign candle evidence");
  check(go({...context,symbol:"BINANCE:SPOT:BTCUSDT"},{...market,coin:"BINANCE:SPOT:BTCUSDT",venue:"Binance",quote:"USDT",kind:"spot",binanceMarket:"spot",binanceSymbol:"BTCUSDT"},"Binance/klines").scope?.venue==="binance","binance distinct from binance_us");
  check(go(context,market,source,{kind:"unknown"}).status==="INVALID_SELECTION","unknown object");
}
test('COP-002B native chart projection',()=>cases((ok,label)=>assert.ok(ok,label)));

test("outbound scope rejects extra fields",()=>{
 const scope={venue:"binance",market_type:"spot",instrument:"BTCUSDT",base:"BTC",quote:"USDT",timeframe:"4h",anchor_close_ms:1800000000000,replay:false,intent:"EXACT",secret:"never"};
 const out=copilotReferenceRequest({status:"READY_LOCAL",remote:"REFERENCE_ONLY",scope},true);
 assert.ok(out&&!Object.hasOwn(out,"secret")&&out.intent==="REFERENCE");
});

test("QRE: point remains bound to trusted visible scope and cannot revive after retirement",()=>{
 const p={closeTime:1800000000000,sliceKey:"slice",objectId:null,nonce:1},rows=[{closeTime:p.closeTime}];
 assert.equal(currentCopilotPoint(p,true,"slice",null,rows),p);
 assert.equal(currentCopilotPoint(p,false,"slice",null,rows),null);
 assert.equal(currentCopilotPoint(p,true,"new",null,rows),null);
 assert.equal(currentCopilotPoint(p,true,"slice","object",rows),null);
 assert.equal(currentCopilotPoint(p,true,"slice",null,[]),null);
 assert.equal(currentCopilotPoint({...p,retired:true},true,"slice",null,rows),null);
 assert.equal(currentCopilotPoint({...p,closeTime:NaN},true,"slice",null,rows),null);
 assert.equal(copilotReferenceRequest({status:"INVALID_SELECTION"},true),null);
});

test("Reference handoff refuses forged market identities, replay and invalid anchors",()=>{
 const scope={venue:"binance",market_type:"spot",instrument:"BTCUSDT",base:"BTC",quote:"USDT",timeframe:"4h",anchor_close_ms:1800000000000,replay:false,intent:"REFERENCE"};
 const snapshot={status:"READY_LOCAL",remote:"REFERENCE_ONLY",scope};
 const go=patch=>copilotReferenceRequest({...snapshot,scope:{...scope,...patch}},true);
 assert.equal(go({}).venue,"binance");
 assert.ok(Object.isFrozen(go({})));
 for(const patch of [{replay:true},{replay:undefined},{replay:0},{venue:"binance_us"},{venue:"hyperliquid"},{market_type:"futures"},{instrument:"ETHUSDT"},{base:"ETH"},{quote:"USD"},{timeframe:"6h"},{anchor_close_ms:NaN},{anchor_close_ms:1},{anchor_close_ms:4102444800001}]){
  assert.equal(go(patch),null);
 }
 assert.equal(copilotReferenceRequest({...snapshot,scope:null},true),null);
 assert.equal(copilotReferenceRequest({...snapshot,focus:{kind:"UNKNOWN"}},true),null);
 assert.equal(copilotReferenceRequest({...snapshot,focus:{kind:"CANDLE"}},true),null);
 assert.equal(copilotReferenceRequest(snapshot,false),null);
 const hyper=go({venue:"hyperliquid",market_type:"perp",instrument:"BTC",quote:"USD",secret:"private"});
 assert.equal(hyper.instrument,"BTC");
 assert.equal(Object.hasOwn(hyper,"secret"),false);
 assert.equal(go({venue:"hyperliquid",market_type:"spot",instrument:"BTC",quote:"USD"}),null);
});
