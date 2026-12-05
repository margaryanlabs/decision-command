import {test} from "node:test";
import assert from "node:assert/strict";
import {evaluate} from "./alpha.mjs";
function checks(){
 const t=86400000+1000,quote=(at,bid=100,ask=100.01,qty=10)=>({kind:"quote",t:at,receivedAt:at,bid,ask,bidQty:qty,askQty:qty}),trade=(at,id)=>({kind:"trade",t:at,receivedAt:at,id,price:100,qty:120}),feature=(id,at,depth=.5)=>({featureId:id,availableAt:at,status:"DESCRIPTIVE_ONLY",flow1sImbalance:1,depthImbalance:depth,quoteAgeMs:10,spreadBps:1});
 const tape=[quote(t-10),trade(t,1),quote(t+100,90,90.01),quote(t+250),quote(t+5250,100.2,100.21)],f=[feature(1,t)],run=(a=tape,b=f)=>evaluate(a,b),a=run(),b=run(tape,[feature(1,t,-.5)]),c=a.results[0].events[0];
 const missing=run(tape.slice(0,-1)),small=run([...tape.slice(0,-1),quote(t+5250,100.2,100.21,.001)]),late=run(tape,[{...f[0],quoteAgeMs:251}]);
 const two=[...tape.slice(0,3),trade(t+150,2),...tape.slice(3)],twoF=[...f,feature(2,t+150)];
 const boundary=28800000*4-3000,bt=[quote(boundary-10),trade(boundary,1),quote(boundary+250),quote(boundary+5250)];
 return [["alignment recognized",a.results[0].completed===1&&a.results[1].signals===0],["divergence recognized",b.results[1].completed===1&&b.results[1].events[0].side===-1],["latency floor",c.entryAt===t+250&&c.entryPrice===100.01],["cross spread at exit",c.exitPrice===100.2],["stress cost monotonic",c.costs[1].netBps<c.costs[0].netBps],["missing exit abstains",missing.results[0].missing===1&&missing.results[0].meanNetBps===null],["size veto",small.results[0].events[0].status==="INSUFFICIENT_DISPLAYED_SIZE"],["stale quote veto",late.results[0].signals===0],["overlap blocked",run(two,twoF).results[0].skippedOverlap===1],["funding boundary veto",run(bt,[feature(1,boundary)]).results[0].events[0].status==="FUNDING_BOUNDARY_UNKNOWN"],["missing entry",run(tape.slice(0,3)).results[0].events[0].status==="MISSING_ENTRY"],["feature mismatch",run(tape,[feature(1,t+1)]).status==="REJECTED"],["low turnover veto",run(tape.map(x=>x.kind==="trade"?{...x,qty:1}:x)).results[0].signals===0],["no authority",a.paperAuthorized===false&&a.liveAuthorized===false]];
}
for(const [name,pass] of checks())test(name,()=>assert.equal(pass,true));
