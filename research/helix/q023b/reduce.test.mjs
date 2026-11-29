import test from 'node:test';
import assert from 'node:assert/strict';
import {replay} from './reduce.mjs';
const D=86400000,F=D/3,T=Date.UTC(2024,0,1),symbol='BCHUSDT';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
function fixture(prices,rate=0){const n=prices.length;return {[symbol]:{symbol,klines:Array.from({length:n+32},(_,i)=>{const t=T+(i-32)*D,[o,c]=prices[i-32]??[100,100];return [t,String(o),String(Math.max(o,c)),String(Math.min(o,c)),String(c),'1',t+D-1];}),funding:Array.from({length:n*3},(_,i)=>({symbol,fundingTime:T+i*F,fundingRate:String(rate),markPrice:'100',rateType:'Regular'}))}};}
const fill=(n=2500,direction=1)=>({symbol,t:T,exit:T+3*D,direction,entryNotional:n});
test('flat no reduction below cap; ordinary fees',()=>{const raw=fixture([[100,100],[100,100],[100,100],[100,100]]);const a=replay([fill(1000)],raw,false),b=replay([fill(1000)],raw,true);near(a.netPct,-.05);assert.deepEqual(a,b);});
test('reduction waits until next open and includes friction',()=>{const raw=fixture([[100,110],[110,110],[110,110],[110,110]]);const a=replay([fill()],raw,true);const z=a.actions.find(x=>x.notional>0);assert.equal(z.t,T+D);near(z.after,.25);near(z.cost,z.notional*.005);near(a.path[0].closeEquity,10243.75);const excess=2750-.25*10243.75;near(z.notional,excess/(1-.25*.005));near(a.netPct,(250-6.25-z.cost-(2750-z.notional)*.0025)/100);});
test('scheduled exit precedes reduction review',()=>{const raw=fixture([[100,100],[100,100],[100,120],[120,120]]);const a=replay([fill(2400)],raw,true);assert.ok(a.actions.some(z=>z.t===T+3*D&&z.notional===0));near(a.reductionNotional,0);});
test('funding applies signed amount only after entry through exit',()=>{const raw=fixture([[100,100],[100,100],[100,100],[100,100]],.001);near(replay([fill(1000)],raw,false).netPct,-.14);near(replay([fill(1000,-1)],raw,false).netPct,.04);});
test('reject missing funding mark',()=>{const raw=fixture([[100,100],[100,100],[100,100],[100,100]]);raw[symbol].funding[0].markPrice='';assert.throws(()=>replay([fill()],raw,true),/FUNDING/);});
test('reject overlapping entries for same symbol',()=>{const raw=fixture([[100,100],[100,100],[100,100],[100,100],[100,100]]);assert.throws(()=>replay([fill(),{...fill(),t:T+D,exit:T+4*D}],raw,true),/FILL/);});
