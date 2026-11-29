import test from 'node:test';
import assert from 'node:assert/strict';
import {shock} from './shock.mjs';
const D=86400000,F=D/3,start=Date.UTC(2026,0,1),end=start+8*D,symbol='BCHUSDT';
function fixture(withShock=true){
 let p=100;const bars=Array.from({length:40},(_,i)=>{const t=start+(i-32)*D,o=p;p*=i===31&&withShock?1.2:1+(i%2?.002:-.002);return [t,String(o),String(Math.max(o,p)),String(Math.min(o,p)),String(p),'1',t+D-1,i===31&&withShock?'200':'100'];});
 const funding=Array.from({length:24},(_,i)=>({symbol,rateType:'Regular',fundingTime:start+i*F,fundingRate:'0.0001',markPrice:'100'}));return {bars,funding};
}
const run=({bars,funding})=>shock(symbol,bars,funding,start,end);
test('minimum usable warmup, first eligible index 33',()=>{const r=run(fixture());assert.equal(r.ops.length,1);assert.equal(r.ops[0].i,33);assert.equal(r.ops[0].side,-1);assert.equal(r.results.length,8);});
test('no shock remains flat, expectancy undefined',()=>{const r=run(fixture(false));assert.equal(r.ops.length,0);assert.ok(r.results.every(x=>x.netPct===0&&x.meanNetBps===null));});
test('missing funding rejected',()=>{const x=fixture();x.funding.pop();assert.throws(()=>run(x),/COUNT/);});
test('invalid bar time rejected',()=>{const x=fixture();x.bars[3][0]++;assert.throws(()=>run(x),/BAR/);});
test('stress costs lower net, opposite gross and funding on one episode',()=>{const r=run(fixture());const a=r.results.find(x=>x.clock==='t'&&x.bps===10&&x.method==='recovery'),b=r.results.find(x=>x.clock==='t'&&x.bps===25&&x.method==='recovery'),c=r.results.find(x=>x.clock==='t'&&x.bps===10&&x.method==='continuation');assert.ok(b.netPct<a.netPct);assert.ok(Math.abs(a.grossPct+c.grossPct)<1e-10);assert.ok(Math.abs(a.fundingPct+c.fundingPct)<1e-10);assert.ok(a.dailyMarkedDDPct>0);});
test('funding clock perturbation changes attribution not signal',()=>{const x=fixture();x.funding[3].fundingTime+=10;const r=run(x);const a=r.results.find(x=>x.clock==='t'&&x.bps===10&&x.method==='recovery'),b=r.results.find(x=>x.clock==='n'&&x.bps===10&&x.method==='recovery');assert.notEqual(a.fundingPct,b.fundingPct);assert.equal(a.completed,b.completed);});
