import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dialogueContext} from './dialogue-context.mjs';
test('no default market or partial ticker match',()=>{for(const q of ['Hello','What is liquidity?','SOLID','ETHICS','Привет'])assert.deepEqual(dialogueContext(q),{symbol:null,reason:'missing'})});
test('explicit supported asset and selected context',()=>{assert.equal(dialogueContext('Analyze Bitcoin').symbol,'BTCUSDT');assert.equal(dialogueContext('Что известно об ETH?').symbol,'ETHUSDT');assert.equal(dialogueContext('SOLUSDT brief').symbol,'SOLUSDT');assert.equal(dialogueContext('Explain the regime','ETHUSDT').symbol,'ETHUSDT')});
test('conflicts and multi-asset queries are not silently mapped',()=>{assert.equal(dialogueContext('BTC and ETH','BTCUSDT').reason,'multiple');assert.equal(dialogueContext('BTC','ETHUSDT').reason,'conflict');assert.equal(dialogueContext('Hello','AAPL').symbol,null)});

// Guard the separation at the UI boundary until browser acceptance runs.
import {readFileSync} from 'node:fs';
test('inferred BTC does not constrain an independent next question',()=>{assert.equal(dialogueContext('Analyze BTC').symbol,'BTCUSDT');assert.equal(dialogueContext('Analyze ETH').symbol,'ETHUSDT');assert.equal(dialogueContext('What is liquidity?').symbol,null)});
test('receipt and archive restore never pin a composer instrument implicitly',()=>{const live=readFileSync(new URL('./live-dialogue.jsx',import.meta.url),'utf8'),main=readFileSync(new URL('./main.jsx',import.meta.url),'utf8');assert.match(live,/onResultAsset\(symbol\);\s*onSnapshot\(symbol,reply,false/);assert.match(live,/onClearAsset\?\.\(\);if\(data.length\)\{onResultAsset\(data.at\(-1\).asset\)/);assert.match(main,/onAsset=\{chooseAsset\} onResultAsset=\{chooseMarketAsset\}/);});

test('registered noncrypto tickers cannot be sent under a selected crypto instrument',()=>{const registry=[{symbol:'AAPL',kind:'equity'},{symbol:'EURUSD',kind:'fx_pair'},{symbol:'V',kind:'equity'}];assert.deepEqual(dialogueContext('Compare BTC and AAPL','BTCUSDT',registry),{symbol:null,reason:'research-workspace',research:['AAPL']});assert.deepEqual(dialogueContext('EURUSD and AAPL',null,registry).research,['AAPL','EURUSD']);assert.equal(dialogueContext('AAPLX','BTCUSDT',registry).symbol,'BTCUSDT');assert.equal(dialogueContext('V signal','BTCUSDT',registry).symbol,'BTCUSDT');assert.deepEqual(dialogueContext('Analyze $V','BTCUSDT',registry).research,['V']);assert.equal(dialogueContext('Analyze ETH',null,registry).symbol,'ETHUSDT')});

import "./financial-plan.test.mjs";

import "./financial-answer-readout.test.mjs";

import "./financial-composition-readout.test.mjs";

import "./device-voice.test.mjs";

import "./attachment-intake.test.mjs";
