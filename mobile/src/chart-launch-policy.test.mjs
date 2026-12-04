import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chartLaunchSearch,extendedResearchAdmission} from './chart-launch-policy.ts';
test('native launch never inherits standalone market, replay, diagnostic or layout query flags',()=>{
 for(const query of ['?market=ETH&timeframe=4h','?close=1700000000000&compare=1','?layout=minimal&renderer=canvas&qa=1&perf=1','?nativeCanvas=1&design=legacy',''])assert.equal(chartLaunchSearch(true,query),'');
});
test('standalone chart launch retains original query semantics',()=>{
 const query='?market=ETH&timeframe=4h&layout=dock';
 assert.equal(chartLaunchSearch(false,query),query);
});

test('extended research cannot keep a mobile fetch or replay owner mounted offscreen',()=>{
 assert.equal(extendedResearchAdmission(true,true),true);
 assert.equal(extendedResearchAdmission(true,false),false);
 assert.equal(extendedResearchAdmission(true,undefined),false);
 assert.equal(extendedResearchAdmission(false,false),true);
});
