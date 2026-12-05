import test from 'node:test';
import assert from 'node:assert/strict';
import {breakout} from './breakout.mjs';
const D=86400000,F=D/3,start=Date.UTC(2025,0,1),end=start+8*D,symbol='ETCUSDT';
function fixture(side=1){
 const klines=Array.from({length:30},(_,i)=>{const t=start+(i-22)*D,p=i===20?100+10*side:i===29?100+5*side:100;return [t,String(p),String(p+1),String(p-1),String(p),'1',t+D-1];});
 const funding=Array.from({length:24},(_,i)=>({symbol,rateType:'Regular',fundingTime:start+i*F,fundingRate:'0.0001',markPrice:'100'}));
 return {klines,funding};
}
const run=x=>breakout(symbol,x.klines,x.funding,start,end);
const get=(r,clock='t',bps=25,method='breakout')=>r.results.find(x=>x.clock===clock&&x.bps===bps&&x.method===method);
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,`${x} != ${y}`);
test('long and short each use only the lagged decision candle',()=>{for(const side of [1,-1]){const r=run(fixture(side));assert.equal(r.ops.length,1);assert.equal(r.ops[0].side,side);assert.equal(r.ops[0].t,start);assert.equal(r.ops[0].exit,start+7*D);assert.equal(get(r).completed,1);}});
test('flat market creates no breakout or momentum trades',()=>{const r=run(fixture(0));assert.equal(r.results.length,8);assert.ok(r.results.every(x=>x.completed===0&&x.netPct===0&&x.meanNetBps===null));});
test('future candles cannot change the first signal',()=>{const x=fixture();const a=run(x);x.klines[21].splice(1,4,'200','201','199','200');x.klines[29].splice(1,4,'50','51','49','50');const b=run(x);assert.deepEqual(a.ops,b.ops);assert.notEqual(get(a).netPct,get(b).netPct);});
test('independent single trade arithmetic: 10% allocation, both fees and funding',()=>{for(const side of [1,-1]){const r=get(run(fixture(side)));const q=side*10,g=q*(5*side),f=-q*100*.0001*21,c=1000*.0025+Math.abs(q)*(100+5*side)*.0025;near(r.netPct,(g+f-c)/100);near(r.grossPct,g/100);near(r.fundingPct,f/100);near(r.costPct,c/100);assert.ok(r.dailyMarkedDDPct>0);}});
test('higher friction reduces net and does not change signal count',()=>{const r=run(fixture());assert.ok(get(r,'t',25).netPct<get(r,'t',10).netPct);assert.equal(get(r,'t',25).completed,get(r,'t',10).completed);});
test('reported and nominal funding clocks differ at shifted entry',()=>{const x=fixture();x.funding[0].fundingTime+=10;const r=run(x);near(get(r,'t').fundingPct-get(r,'n').fundingPct,-.001);assert.equal(get(r,'t').completed,get(r,'n').completed);});
test('missing funding, gaps and malformed data fail closed',()=>{let x=fixture();x.funding.pop();assert.throws(()=>run(x),/COUNT/);x=fixture();x.klines[2][0]++;assert.throws(()=>run(x),/BAR/);x=fixture();x.funding[1].fundingRate='';assert.throws(()=>run(x),/FUNDING/);x=fixture();x.funding[1].symbol='OTHER';assert.throws(()=>run(x),/FUNDING/);});
