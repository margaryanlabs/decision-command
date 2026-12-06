import {test} from 'node:test';
import assert from 'node:assert/strict';
import {comparisonOwnerDemand,comparisonPollDelay,mergeComparisonPane,comparisonProviderKey,comparisonProviderBackoff,recordComparisonBackoff} from './comparison-resource-policy.ts';
const sources=[{kind:'FETCH',leader:0},{kind:'SHARED',leader:0},{kind:'FETCH',leader:2}];
const demand=(active,pane,plan=sources)=>[...comparisonOwnerDemand(plan,active,pane)];
test('wide grid retains every independent owner without duplicate subscriptions',()=>{
 assert.deepEqual(demand(true,null),[0,2]);
 assert.deepEqual(demand(true,null,[]),[]);
 assert.deepEqual(demand(true,null,[{kind:'PRIMARY',leader:null}]),[]);
});
test('expanded comparison keeps its original shared leader even if leader pane is hidden',()=>{
 assert.deepEqual(demand(true,0),[]);
 assert.deepEqual(demand(true,1),[0]);
 assert.deepEqual(demand(true,2),[0]);
 assert.deepEqual(demand(true,3),[2]);
 assert.deepEqual(demand(true,1,[{kind:'PRIMARY',leader:null}]),[]);
});
test('hidden workspace and unavailable or invalid ownership fail closed',()=>{
 for(const pane of [null,0,1,2,3])assert.deepEqual(demand(false,pane),[]);
 assert.deepEqual(demand(true,1,[{kind:'SHARED',leader:9}]),[]);
 assert.deepEqual(demand(true,1,[{kind:'UNAVAILABLE',leader:null}]),[]);
 assert.deepEqual(demand(true,99),[0,2]);
});
test('background or offline state never schedules a polling timer',()=>{
 for(const interrupted of [false,true]){
  assert.equal(comparisonPollDelay(false,true,interrupted,15000,120000),null);
  assert.equal(comparisonPollDelay(true,false,interrupted,15000,120000),null);
 }
});
test('resume after interruption preserves provider backoff and normal cadence',()=>{
 assert.equal(comparisonPollDelay(true,true,true,15000,-10),0);
 assert.equal(comparisonPollDelay(true,true,true,15000,120000),120000);
 assert.equal(comparisonPollDelay(true,true,false,15000,1000),15000);
 assert.equal(comparisonPollDelay(true,true,false,15000,300000),300000);
});

test('retired market or interval callback cannot overwrite new pane scope',()=>{
 const base={market:'BTC',interval:'1h',viewCount:42,end:123};
 for(const current of [{...base,market:'ETH'},{...base,interval:'8h'}])assert.equal(mergeComparisonPane(current,base,{...base,viewCount:60}),current);
});
test('same scope merges only changed fields and retains concurrent independent settings',()=>{
 const base={market:'BTC',interval:'1h',viewCount:42,study:'ema20'};
 const current={...base,study:'sma50',end:123};
 assert.deepEqual(mergeComparisonPane(current,base,{...base,viewCount:60}),{...current,viewCount:60});
 assert.equal(mergeComparisonPane(current,base,base),current);
});
test('explicit timeframe or market change retires prior historical cutoff and future margin',()=>{
 const base={market:'BTC',interval:'1h',viewCount:42};
 const current={...base,end:123,futureBars:4,study:'sma50'};
 for(const next of [{...base,interval:'8h'},{...base,market:'ETH'}])assert.deepEqual(mergeComparisonPane(current,base,next),{...current,market:next.market,interval:next.interval,end:undefined,futureBars:undefined});
});

test('provider backoff survives market and timeframe or limit changes within an owner',()=>{
 const limits=new Map(),now=1800000000000;
 assert.equal(recordComparisonBackoff(limits,'BTC','429',now),now+120000);
 assert.equal(comparisonProviderBackoff(limits,'ETH',now+1000),now+120000);
 assert.equal(comparisonProviderBackoff(limits,'BINANCE:BTCUSDT',now+1000),0);
 assert.equal(comparisonProviderBackoff(limits,'BTC',now+120000),0);
 assert.equal(comparisonProviderKey('BINANCE:ETHUSDT'),'binance');
 assert.equal(comparisonProviderKey('SOL'),'hyperliquid');
});
test('new shorter provider limit cannot reduce existing restriction',()=>{
 const limits=new Map(),now=1800000000000;
 assert.equal(recordComparisonBackoff(limits,'BTC','451',now),now+300000);
 assert.equal(recordComparisonBackoff(limits,'ETH','429',now+1000),now+300000);
 assert.equal(recordComparisonBackoff(limits,'BINANCE:BTCUSDT','429',now),now+120000);
 assert.equal(limits.size,2);assert.equal(recordComparisonBackoff(limits,'SOL','500',now),now+300000);
});
test('invalid polling cadence cannot cause zero-delay normal polling',()=>{
 for(const v of [NaN,Infinity,-Infinity])assert.equal(comparisonPollDelay(true,true,false,v,v),15000);
 assert.equal(comparisonPollDelay(true,true,false,0,0),1000);
 assert.equal(comparisonPollDelay(true,true,true,15000,NaN),0);
 assert.equal(comparisonPollDelay(false,true,false,NaN,NaN),null);
});
