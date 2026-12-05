import {mkdtempSync,rmSync,readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {appendSynthetic,verify} from './journal.mjs';
const D=86400000,T=Date.UTC(2026,11,1),S=['BCHUSDT','DOGEUSDT','NEARUSDT'];
function rows(t=T){return S.map(symbol=>{const bars=Array.from({length:32},(_,i)=>{const ts=t-(33-i)*D,c=100+i%2;return [ts,c,c,c,c,1,ts+D-1,100]});return {symbol,status:'INPUT',input:{symbol,contextSymbol:'BTCUSDT',t,asset:bars,btc:bars}}})}
const missed=()=>S.map(symbol=>({symbol,status:'MISSED',input:null,reason:'synthetic outage'}));
function use(fn){const dir=mkdtempSync(join(tmpdir(),'helix-journal-'));try{fn(dir)}finally{rmSync(dir,{recursive:true,force:true})}}
test('empty journal',()=>use(d=>assert.equal(verify(d).count,0)));
test('persist and replay two days',()=>use(d=>{const a=appendSynthetic(d,rows(),T-1);const b=appendSynthetic(d,rows(T+D),T+D-1);assert.equal(b.count,2);assert.deepEqual(verify(d,{count:1,head:a.head}),b)}));
test('explicit missed receipt',()=>use(d=>assert.equal(appendSynthetic(d,missed(),T).failures,3)));
test('reject late input',()=>use(d=>assert.throws(()=>appendSynthetic(d,rows(),T),/DECISION_TIME/)));
test('reject early input',()=>use(d=>assert.throws(()=>appendSynthetic(d,rows(),T-D-1),/DECISION_TIME/)));
test('reject incomplete day',()=>use(d=>assert.throws(()=>appendSynthetic(d,rows().slice(1),T-1),/DAY/)));
test('reject wrong symbol',()=>use(d=>assert.throws(()=>appendSynthetic(d,rows().reverse(),T-1),/SYMBOL/)));
test('reject future candle',()=>use(d=>{const r=rows();r[0].input.asset[31][0]+=D;assert.throws(()=>appendSynthetic(d,r,T-1),/INPUT/)}));
test('detect altered record',()=>use(d=>{appendSynthetic(d,rows(),T-1);const p=join(d,'000000.json'),e=JSON.parse(readFileSync(p));e.recordedAt--;writeFileSync(p,JSON.stringify(e));assert.throws(()=>verify(d),/CHAIN/)}));
test('detect truncation with checkpoint',()=>use(d=>{const a=appendSynthetic(d,rows(),T-1);unlinkSync(join(d,'000000.json'));assert.throws(()=>verify(d,a),/TRUNCATION/)}));
test('reject wrong checkpoint',()=>use(d=>{appendSynthetic(d,rows(),T-1);assert.throws(()=>verify(d,{count:1,head:'wrong'}),/CHECKPOINT/)}));
test('reject skipped day',()=>use(d=>assert.throws(()=>appendSynthetic(d,rows(T+D),T+D-1),/DECISION_TIME/)));
test('no activation',()=>use(d=>{const a=appendSynthetic(d,rows(),T-1);assert.equal(a.holdoutActivated,false);assert.equal(a.executionAuthorized,false);assert.equal(a.externallyTimestamped,false)}));
