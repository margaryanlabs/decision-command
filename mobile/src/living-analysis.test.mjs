import test from 'node:test';
import assert from 'node:assert/strict';
import {compareDialogueObservations as compare} from './living-analysis.mjs';
const H=3600000,t=1800000000000;
function turn(asset,observed,id,close=100,ret=1){return {asset,reply:{evidence:[{tool:'market',payload:{state:'OBSERVED',decision:'WAIT',context:{instrument:asset,venue:'binance_us',market_type:'spot',quote:'USDT',timeframe:'1h'},evidence_id:id.repeat(64),artifact_id:({a:'d',b:'e',c:'f'}[id]??'9').repeat(64),observed_ms:observed,available_ms:observed+1000,facts:{close,return_24h_pct:ret}}}]}};}
const a=turn('BTCUSDT',t,'a'),b=turn('BTCUSDT',t+H,'b',105,-1);
test('same instrument, distinct new close and two receipts',()=>{const v=compare([a,turn('ETHUSDT',t,'c'),b],2);assert.equal(v.state,'NEW_OBSERVATION');assert.ok(Math.abs(v.changePct-5)<1e-9);assert.equal(v.directionChanged,true);assert.equal(v.hoursBetween,1);assert.equal(v.before.id,'a'.repeat(64));assert.equal(v.tradeAuthorized,false)});
test('no false revision for repeated close or conflicting same-period data',()=>{assert.equal(compare([a,a],1).state,'SAME_OBSERVATION');assert.equal(compare([a,turn('BTCUSDT',t,'b')],1).state,'REVIEW_REQUIRED')});
test('reverse chronology or reused receipt is not new evidence',()=>{assert.equal(compare([b,a],1).state,'REVIEW_REQUIRED');assert.equal(compare([a,turn('BTCUSDT',t+H,'a')],1).state,'REVIEW_REQUIRED')});
test('no cross-asset, pending, or mismatched scope comparison',()=>{assert.equal(compare([a,turn('ETHUSDT',t+H,'b')],1),null);assert.equal(compare([a,{...b,pending:true}],1),null);const broken=structuredClone(b);broken.reply.evidence[0].payload.context.venue='hyperliquid';assert.equal(compare([a,broken],1),null)});
test('historical status and elapsed hours are retained without claiming gaps',()=>{const v=compare([{...a,archived:true},turn('BTCUSDT',t+3*H,'b')],1);assert.equal(v.before.historical,true);assert.equal(v.hoursBetween,3);assert.equal(v.scope,'DIALOGUE_OBSERVATIONS_ONLY')});
