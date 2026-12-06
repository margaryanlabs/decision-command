import {test} from 'node:test';
import assert from 'node:assert/strict';
import {observerReceipt,eyeReferenceReceipt,activityFilter,admitForegroundObserver,copilotObserverView} from './observer-activity.mjs';
const to=1799999999999,now=1800000000000,scope=JSON.stringify(["hyperliquid","perp","ETH","1h","Hyperliquid/candleSnapshot"]);
const event={id:"original",kind:"BOS_CONFIRMED",scope,from:to-3600000,to,side:"UP",price:2000,objectId:"native-bos",source:"Hyperliquid/candleSnapshot"};
test("observer preserves exact market and candle boundaries without authority",()=>{const r=observerReceipt({...event,token:"private"},now);assert.equal(r.symbol,"ETH");assert.equal(r.close,to);assert.equal(r.kind,"observer");assert.equal(r.detail.objectId,"native-bos");assert.equal(r.token,undefined);assert.equal(r.authorizesTrade,undefined)});
test("candidate is not promoted to BOS; invalid provider, time and price denied",()=>{assert.equal(observerReceipt({...event,kind:"SHIFT_CANDIDATE"},now).event,"SHIFT_CANDIDATE");for(const e of [{...event,source:"Binance/klines"},{...event,from:to-1},{...event,to:now},{...event,price:NaN},{...event,scope:'[]'}])assert.equal(observerReceipt(e,now),null)});
test("deduplication is independent of original id and local receipt time",()=>{assert.equal(observerReceipt(event,now).id,observerReceipt({...event,id:"another"},now+1).id)});
test("ATR and level semantics are validated",()=>{assert.equal(observerReceipt({...event,kind:"ATR_CHANGE",before:1,after:1.4,changePct:40},now).event,"ATR_CHANGE");assert.equal(observerReceipt({...event,kind:"ATR_CHANGE",before:1,after:1.4,changePct:99},now),null);assert.equal(observerReceipt({...event,kind:"LEVEL_NO_LONGER_DETECTED",side:"support",before:2000,after:null},now).detail.after,null)});
test("EYE handoff is an observation reference, never a candle or AI result",()=>{const d={symbol:"ETHUSDT",question:"not retained",eyeReference:{symbol:"ETH",source:"Hyperliquid",freshness:"partial",observedAt:now-1000}};const r=eyeReferenceReceipt(d,now);assert.equal(r.kind,"eye");assert.equal(r.close,null);assert.equal(r.question,undefined);assert.equal(eyeReferenceReceipt({...d,symbol:"BTCUSDT"},now),null);assert.equal(eyeReferenceReceipt(d,now+181000),null);assert.deepEqual(activityFilter([r,observerReceipt(event,now)],"eye","ETH"),[r])});

test("semantically identical scopes deduplicate; non-string interval denied",()=>{assert.equal(observerReceipt({...event,scope:JSON.stringify(JSON.parse(scope),null,2)},now).id,observerReceipt(event,now).id);assert.equal(observerReceipt({...event,scope:JSON.stringify(["hyperliquid","perp","ETH",["1h"],"Hyperliquid/candleSnapshot"])},now),null)});
test("Observer admission fails closed outside visible chart and document",()=>{assert.equal(admitForegroundObserver([event],true,true),true);for(const [rows,chart,page] of [[[event],false,true],[[event],true,false],[[event],1,true],[[event],true,undefined],[{},true,true],[Array(21).fill(event),true,true]])assert.equal(admitForegroundObserver(rows,chart,page),false)});

test('CoPilot observer view scopes exact instrument, interval and closed cutoff',()=>{
 const r=observerReceipt(event,now),s={venue:'hyperliquid',market_type:'perp',quote:'USD',instrument:'ETH',base:'ETH',timeframe:'1h',anchor_close_ms:to+1,replay:false};
 const watch={id:'watch:1',kind:'watch',symbol:'ETH',interval:'1h',source:'Charts local watch',direction:'ABOVE',level:2000,bars:1,close:to,observedAt:now};
 const rows=[r,watch,r,{...r,id:'foreign',symbol:'BTC'},{...r,id:'interval',interval:'4h'},{...r,id:'future',close:to+1,observedAt:now+100},{...r,id:'research',kind:'research'},{...watch,id:'bad',source:'server'}];
 const v=copilotObserverView(rows,s,'CHART_READY','FOLLOW');assert.deepEqual(v.counts,{observer:1,watch:0});assert.equal(v.entries.length,1);assert.equal(v.status,'CHART_READY');
 const pinned=copilotObserverView(rows,s,'CHART_READY','PIN');assert.equal(pinned.status,'PINNED');assert.deepEqual(pinned.counts,v.counts);
 assert.equal(copilotObserverView(rows,s,'CHART_READY','INDEPENDENT'),null);assert.equal(copilotObserverView(rows,{...s,replay:true},'CHART_READY','FOLLOW'),null);
});
test('CoPilot summary is bounded and missing observations remain empty',()=>{
 const s={venue:'hyperliquid',market_type:'perp',quote:'USD',instrument:'ETH',base:'ETH',timeframe:'1h',anchor_close_ms:to+1,replay:false};
 const r=observerReceipt(event,now),rows=Array.from({length:5},(_,i)=>({...r,id:'local:'+i,close:to-i*3600000}));
 const v=copilotObserverView(rows,s,'OFFLINE','FOLLOW');assert.equal(v.status,'OFFLINE');assert.equal(v.counts.observer,5);assert.equal(v.entries.length,3);assert.equal(v.entries[0].close,to);
 assert.deepEqual(copilotObserverView([],s,'unexpected','FOLLOW').counts,{observer:0,watch:0});
});

test('legacy watch without venue never becomes exact chart evidence and PIN excludes late observations',()=>{
 const s={venue:'hyperliquid',market_type:'perp',quote:'USD',instrument:'ETH',base:'ETH',timeframe:'1h',anchor_close_ms:to+1,replay:false};
 const r=observerReceipt(event,now),late={...r,id:'late',observedAt:now+1},watch={id:'w',kind:'watch',source:'Charts local watch',symbol:'ETH',interval:'1h',direction:'ABOVE',level:2000,bars:1,close:to,observedAt:now};
 assert.equal(copilotObserverView([r,late,watch],s,'CHART_READY','FOLLOW').entries.length,2);
 assert.deepEqual(copilotObserverView([r,late,watch],s,'CHART_READY','PIN').counts,{observer:1,watch:0});
});
