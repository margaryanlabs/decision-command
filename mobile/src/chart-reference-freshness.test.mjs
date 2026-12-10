import {test} from 'node:test';
import assert from 'node:assert/strict';
import {currentChartReference,displayChartReference} from './chart-reference-freshness.mjs';
const now=1800000060000,span=3600000,close=Math.floor((now-2000)/span)*span-1;
const chart={state:'READY',venue:'Hyperliquid',interval:'1h',close,fetchedAt:now-1000,selected:'level',point:{id:'level'}};
test('original receipt remains eligible while latest settled close is current',()=>{assert.equal(currentChartReference(chart,now),chart);assert.equal(displayChartReference(chart,now),chart)});
test('receipt expires after 180 seconds even if chart tab stops publishing',()=>{assert.equal(currentChartReference(chart,chart.fetchedAt+180000),chart);assert.equal(currentChartReference(chart,chart.fetchedAt+180001),null);const v=displayChartReference(chart,chart.fetchedAt+180001);assert.equal(v.state,'STALE');assert.equal(v.point,null);assert.equal(v.selected,null)});
test('missing future inconsistent timestamps or unsupported intervals are withheld',()=>{for(const p of [{fetchedAt:null},{fetchedAt:now+1},{fetchedAt:close},{close:close-span},{close:close-1},{interval:'1w'},{interval:'6h'},{state:'REPLAY'},{venue:'Binance'}])assert.equal(currentChartReference({...chart,...p},now),null)});
test('new settled candle invalidates old close despite recent transport receipt',()=>{const boundary=close+1+span;assert.equal(currentChartReference({...chart,fetchedAt:boundary},boundary+1999)?.state,'READY');assert.equal(currentChartReference({...chart,fetchedAt:boundary},boundary+2000),null)});
test('new close requires a post-settlement receipt before CoPilot or Point Ask',()=>{
 const boundary=close+1+span,newClose=boundary-1;
 for(const delta of [0,1,1999]){
  const early={...chart,close:newClose,fetchedAt:boundary+delta};
  assert.equal(currentChartReference(early,boundary+delta),null);
  assert.equal(currentChartReference(early,boundary+2000),null);
  assert.equal(displayChartReference(early,boundary+2000).point,null);
 }
 const settled={...chart,close:newClose,fetchedAt:boundary+2000};
 assert.equal(currentChartReference(settled,boundary+2000),settled);
});
