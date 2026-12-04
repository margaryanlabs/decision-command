import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pointReference,pointDraft,pointPresentation,pointCheckQuestion} from './point-ask.mjs';
const now=1800000000000,close=1700000000000;
const chart={coin:'BTC',base:'BTC',quote:'USD',venue:'Hyperliquid',kind:'perp',state:'READY',interval:'4h',close,selected:'object:1',point:{id:'object:1',kind:'support_zone',state:'CANDIDATE',source:'Hyperliquid/candleSnapshot',symbol:'BTC',interval:'4h',asOf:close+1,confirmedAt:close,price:60000}};
const compare={symbol:'BTCUSDT',question:'Research Binance.US Spot (1h) separately from Hyperliquid Perp (4h).'};
test('selected reference retains candidate status and registry cutoff',()=>{const p=pointReference(chart,now);assert.equal(p.state,'CANDIDATE');assert.equal(p.cutoff,close+1);assert.equal(p.price,60000);assert.ok(Object.isFrozen(p));});
test('mismatched market, selection, source, candle slice or timestamp are rejected',()=>{for(const patch of [{state:'REPLAY'},{state:'STALE'},{kind:'spot'},{selected:'other'},{close:now},{point:{...chart.point,symbol:'ETH'}},{point:{...chart.point,source:'Binance/klines'}},{point:{...chart.point,asOf:close}},{point:{...chart.point,confirmedAt:now}},{point:{...chart.point,price:NaN}}])assert.equal(pointReference({...chart,...patch},now),null);});
test('draft separates observation and verification in both languages',()=>{assert.match(pointDraft(chart,compare,false,now).question,/local reference, not evidence/);assert.match(pointDraft(chart,compare,true,now).question,/локальная ссылка, не доказательство/);assert.equal(pointDraft(chart,{...compare,symbol:'ETHUSDT'},false,now),null);});
test('oversized question and unsupported objects fail closed',()=>{assert.equal(pointDraft(chart,{...compare,question:'a'.repeat(1600)},false,now),null);assert.equal(pointReference({...chart,point:{...chart.point,kind:'drawing'}},now),null);});

test('point reference rejects a confirmation after the final observed candle',()=>{assert.equal(pointReference({...chart,point:{...chart.point,confirmedAt:close+1}},now),null);});

test('each registered object has a specific bilingual verification question',()=>{
 for(const kind of ['support_zone','resistance_zone','trendline','swing','structure_event','fibonacci']){
  const c={...chart,point:{...chart.point,kind}};
  for(const ru of [true,false]){const check=pointCheckQuestion(kind,ru);assert.ok(check);assert.ok(pointDraft(c,compare,ru,now).question.endsWith(check));}
 }
 assert.equal(pointCheckQuestion('candle'),null);assert.equal(pointCheckQuestion('drawing'),null);
});
test('object presentation preserves candidate state and cutoff, rejects malformed values',()=>{
 const p=pointReference(chart,now),v=pointPresentation(p,true);
 assert.equal(v.label,'Зона поддержки');assert.equal(v.state,'Кандидат');assert.equal(v.cutoff,new Date(close+1).toISOString());assert.equal(v.confirmed,new Date(close).toISOString());
 assert.equal(pointPresentation({...p,price:NaN}),null);assert.equal(pointPresentation({...p,kind:'drawing'}),null);assert.equal(pointPresentation({...p,confirmedAt:p.cutoff}),null);
});
