import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pointReference,pointDraft} from './point-ask.mjs';
const now=1800000000000,close=1700000000000;
const chart={coin:'BTC',base:'BTC',quote:'USD',venue:'Hyperliquid',kind:'perp',state:'READY',interval:'4h',close,selected:'object:1',point:{id:'object:1',kind:'support_zone',state:'CANDIDATE',source:'Hyperliquid/candleSnapshot',symbol:'BTC',interval:'4h',asOf:close+1,confirmedAt:close,price:60000}};
const compare={symbol:'BTCUSDT',question:'Research Binance.US Spot (1h) separately from Hyperliquid Perp (4h).'};
test('selected reference retains candidate status and registry cutoff',()=>{const p=pointReference(chart,now);assert.equal(p.state,'CANDIDATE');assert.equal(p.cutoff,close+1);assert.equal(p.price,60000);assert.ok(Object.isFrozen(p));});
test('mismatched market, selection, source, candle slice or timestamp are rejected',()=>{for(const patch of [{state:'REPLAY'},{state:'STALE'},{kind:'spot'},{selected:'other'},{close:now},{point:{...chart.point,symbol:'ETH'}},{point:{...chart.point,source:'Binance/klines'}},{point:{...chart.point,asOf:close}},{point:{...chart.point,confirmedAt:now}},{point:{...chart.point,price:NaN}}])assert.equal(pointReference({...chart,...patch},now),null);});
test('draft separates observation and verification in both languages',()=>{assert.match(pointDraft(chart,compare,false,now).question,/local reference, not evidence/);assert.match(pointDraft(chart,compare,true,now).question,/локальная ссылка, не доказательство/);assert.equal(pointDraft(chart,{...compare,symbol:'ETHUSDT'},false,now),null);});
test('oversized question and unsupported objects fail closed',()=>{assert.equal(pointDraft(chart,{...compare,question:'a'.repeat(1600)},false,now),null);assert.equal(pointReference({...chart,point:{...chart.point,kind:'drawing'}},now),null);});

test('point reference rejects a confirmation after the final observed candle',()=>{assert.equal(pointReference({...chart,point:{...chart.point,confirmedAt:close+1}},now),null);});
