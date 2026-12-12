import test from 'node:test';
import assert from 'node:assert/strict';
import {decision,append,verifyChain} from './decision.mjs';
const D=86400000,t=Date.UTC(2027,0,2),sym='BCHUSDT';
function fixture(sign=1,volume=3){let p=100;return Array.from({length:32},(_,i)=>{p*=Math.exp(i===31?sign*.15:i%2?.01:-.01);const time=t-(33-i)*D;return [time,String(p),String(p*1.01),String(p*.99),String(p),'1',time+D-1,String(i===31?volume*100:100)];});}
const run=(rows=fixture(),at=t-1000,blocked=0)=>decision(sym,t,rows,at,blocked);
test('positive shock follows continuation',()=>{const r=run();assert.equal(r.side,1);assert.equal(r.exitAt,t+3*D);assert.equal(r.paperAuthorized,false);assert.equal(r.liveAuthorized,false);});
test('negative shock follows continuation',()=>assert.equal(run(fixture(-1)).side,-1));
test('volume veto',()=>assert.equal(run(fixture(1,1)).side,0));
test('overlap veto',()=>assert.equal(run(fixture(),t-1000,t+D).reason,'OVERLAP'));
test('reject late and premature observation',()=>{assert.throws(()=>run(fixture(),t));assert.throws(()=>run(fixture(),t-D-1));});
test('reject future bar and missing warmup',()=>{const a=fixture();a[31][0]+=D;assert.throws(()=>run(a));assert.throws(()=>run(fixture().slice(1)));});
test('reject malformed candle and window boundary',()=>{const a=fixture();a[3][4]='NaN';assert.throws(()=>run(a));assert.throws(()=>decision(sym,t-D,fixture(),t-D-1000));});
test('local hash chain detects edits and omitted tail with pinned head',()=>{const root='a'.repeat(64),a=append(root,run()),b=append(a.hash,{outcome:'MISSED'});assert.equal(verifyChain(root,[a,b],b.hash),true);assert.equal(verifyChain(root,[a],b.hash),false);assert.equal(verifyChain(root,[{...a,record:{...a.record,side:-1}},b],b.hash),false);});
