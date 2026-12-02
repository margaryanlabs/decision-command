import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dialogueContext} from './dialogue-context.mjs';
test('no default market or partial ticker match',()=>{for(const q of ['Hello','What is liquidity?','SOLID','ETHICS','Привет'])assert.deepEqual(dialogueContext(q),{symbol:null,reason:'missing'})});
test('explicit supported asset and selected context',()=>{assert.equal(dialogueContext('Analyze Bitcoin').symbol,'BTCUSDT');assert.equal(dialogueContext('Что известно об ETH?').symbol,'ETHUSDT');assert.equal(dialogueContext('SOLUSDT brief').symbol,'SOLUSDT');assert.equal(dialogueContext('Explain the regime','ETHUSDT').symbol,'ETHUSDT')});
test('conflicts and multi-asset queries are not silently mapped',()=>{assert.equal(dialogueContext('BTC and ETH','BTCUSDT').reason,'multiple');assert.equal(dialogueContext('BTC','ETHUSDT').reason,'conflict');assert.equal(dialogueContext('Hello','AAPL').symbol,null)});
