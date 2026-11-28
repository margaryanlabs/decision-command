import {test} from "node:test";
import assert from "node:assert/strict";
import {replayPair} from "../research/helix/q011b/replay.mjs";
function runChecks(){
 const H=14400000,start=0,end=140*H;
 const data=(price,move)=>({bars:Array.from({length:140},(_,i)=>({t:i*H,open:i<128?price:price*move,close:price})),events:[]});
 const a=data(100,1.01),b=data(100,1.02);
 const spy=(x,y,t)=>{if(x.at(-1).t+H!==t||y.at(-1).t+H!==t)throw Error("Leak");return {reason:"RESIDUAL_ANOMALY_UNVALIDATED",beta:1,z:3};};
 const r=replayPair(a,b,start,end,spy);
 const test=(name,pass)=>[name,!!pass];
 let rejects=false;try{replayPair({...a,bars:a.bars.slice(1)},b,start,end,spy)}catch{rejects=true}
 return [test("closed signal and next open",r.events[0].entry===122*H),test("six bars exit",r.events[0].exit===128*H),test("no overlap",r.events.every((e,i)=>!i||e.entry>=r.events[i-1].exit)),test("hedge gross",Math.abs(r.events[0].gross+.005)<1e-12),test("opposite comparator",r.costs[0].continuation.grossMeanBps===-r.costs[0].reversion.grossMeanBps),test("stress cost decreases net",r.costs[1].reversion.netMeanBps<r.costs[0].reversion.netMeanBps),test("missing bars rejected",rejects),test("no authority",!r.paperAuthorized&&!r.liveAuthorized),test("funding boundary and sign",Math.abs(replayPair({...a,events:[{t:122*H,mark:100,rate:.001},{t:128*H,mark:100,rate:.001}]},b,start,end,spy).events[0].funding+.0005)<1e-12),test("cash comparator",r.costs.every(c=>c.cash.netCumulativeBps===0))];
}
for(const [name,pass] of runChecks())test(name,()=>assert.equal(pass,true));
