import {test} from 'node:test';
import assert from 'node:assert/strict';
import {describeObservation} from './observation.mjs';
function checks(){
 const book={E:1000,T:999,lastUpdateId:1,bids:Array.from({length:20},(_,i)=>[String(100-i),"1"]),asks:Array.from({length:20},(_,i)=>[String(101+i),"1"])},tr=[{a:1,T:1000,p:"100",q:"2",m:true},{a:2,T:1001,p:"101",q:"1",m:false}],run=(b=book,t=tr)=>describeObservation("BTCUSDT",b,t),x=run();
 return [["valid observation",x.status==="DESCRIPTIVE_ONLY"],["notional and side",x.tradePage.buyQuote===101&&x.tradePage.sellQuote===200],["spread",Math.abs(x.book.spreadBps-10000/100.5)<1e-7],["no synchronization",!x.synchronized&&!x.forwardEligible&&x.markout===null&&x.latencyMs===null],["no authorization",!x.liveAuthorized&&!x.paperAuthorized],["crossed rejected",run({...book,asks:book.bids.map(([p,q])=>[String(81+Number(p)-100),q]).reverse()}).status==="REJECTED"],["trade gap rejected",run(book,[tr[0],{...tr[1],a:3}]).status==="REJECTED"],["regression rejected",run(book,[tr[0],{...tr[1],T:999}]).status==="REJECTED"],["bad quantity rejected",run(book,[{...tr[0],q:"0"}]).status==="REJECTED"],["missing level rejected",run({...book,bids:book.bids.slice(1)}).status==="REJECTED"],["empty trades rejected",run(book,[]).status==="REJECTED"],["invalid maker flag rejected",run(book,[{...tr[0],m:"true"}]).status==="REJECTED"]];
}
for(const [name,pass] of checks())test(name,()=>assert.equal(pass,true));
