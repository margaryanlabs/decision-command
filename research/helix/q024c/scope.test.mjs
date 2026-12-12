import test from 'node:test';
import assert from 'node:assert/strict';
import {createDepthSync} from '../q010c/depth-sync.mjs';
import {observeRisk} from '../q023a/observe-risk.mjs';
const t=1700000000000;
const risk=symbol=>observeRisk({asOf:t,observedAt:t,maxAgeMs:1000,equityUsd:10000,positions:[{symbol,quantity:1,mark:100,observedAt:t}],proposedGrossUsd:0});
for(const symbol of ['BTCUSDT','ETHUSDT','SOLUSDT'])test(symbol+' transport scope does not confer adaptive risk scope',()=>{assert.equal(createDepthSync(symbol).status().state,'BUFFERING');const r=risk(symbol);assert.equal(r.assessment,'BLOCK');assert.equal(r.reason,'INVALID_POSITION_OR_MARK');assert.equal(r.liveAuthorized,false);assert.equal(r.paperAuthorized,false);});
for(const symbol of ['BCHUSDT','DOGEUSDT','NEARUSDT'])test(symbol+' adaptive risk scope does not confer transport scope',()=>{assert.throws(()=>createDepthSync(symbol),/INVALID_CONFIG/);const r=risk(symbol);assert.equal(r.assessment,'WITHIN_CAP');assert.equal(r.status,'WAIT');assert.equal(r.proposedEntryAllowed,false);assert.equal(r.liveAuthorized,false);assert.equal(r.paperAuthorized,false);});
