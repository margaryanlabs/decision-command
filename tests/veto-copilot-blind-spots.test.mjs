import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectBlindSpots} from '../src/domain/veto-copilot-blind-spots.mjs';
function cases(check){
 const t=1800000000000,rows=Array.from({length:60},(_,i)=>({closeTime:t+i*300000,close:100})),last=rows.at(-1).closeTime;
 const context={symbol:"BTC",interval:"5m",asOf:last+1,replaying:false,result:{status:"READY",rows,lastCloseTime:last,direction:"DOWN"},objects:[],visibleWindow:{lastCloseTime:last}};
 const p={status:"READY_LOCAL",scope:{anchor_close_ms:last+1,timeframe:"5m",replay:false},sliceKey:"x",source:"Hyperliquid/candleSnapshot",focus:null};
 const run=(c=context,s=p,a="UP")=>inspectBlindSpots(c,s,a);
 check(run().findings[0].code==="DIRECTION_CONFLICT","explicit counter evidence");
 check(run(context,p,"NEUTRAL").findings.length===0,"no assumption invented");
 check(run().decision==="WAIT"&&run().grantsExecutionAuthority===false,"no execution");
 check(run().coverage.includes("EDGE_NOT_EVALUATED"),"coverage");
 check(run({...context,result:{...context.result,status:"STALE"}}).status==="UNAVAILABLE","stale");
 check(run(context,{...p,scope:{...p.scope,anchor_close_ms:last}}).status==="UNAVAILABLE","wrong cutoff");
 check(run({...context,result:{...context.result,rows:[...rows.slice(0,-1),rows[0]]}}).status==="UNAVAILABLE","duplicate");
 check(run({...context,visibleWindow:{lastCloseTime:rows[10].closeTime}}).findings.some(x=>x.code==="VIEW_BEHIND_ANALYSIS"),"panned");
 check(run(context,{...p,focus:{kind:"OBJECT",state:"BROKEN",id:"line",confirmedAt:last}}).findings.some(x=>x.code==="BROKEN_OBJECT"),"broken");
 const e={kind:"structure_event",symbol:"BTC",interval:"5m",source:p.source,asOf:last+1,confirmedAt:last,id:"bos",state:"CONFIRMED",label:"BOS_DOWN",price:100,candleRefs:[rows[58].closeTime,last],anchors:[{time:rows[58].closeTime,confirmedAt:rows[58].closeTime},{time:last,confirmedAt:last,price:100}]};
 check(run({...context,objects:[e]}).findings.some(x=>x.code==="OPPOSING_BOS"),"opposing BOS");
 check(!run({...context,objects:[{...e,source:"Binance/klines"}]}).findings.some(x=>x.code==="OPPOSING_BOS"),"foreign");
 check(!run({...context,objects:[{...e,confirmedAt:last-300000}]}).findings.some(x=>x.code==="OPPOSING_BOS"),"historical not current");
 check(run({...context,objects:[{...e,state:"CANDIDATE",label:"SHIFT? DOWN"}]}).findings.some(x=>x.code==="SHIFT_CANDIDATE"),"candidate");
 check(run({...context,replaying:true},{...p,scope:{...p.scope,replay:true}}).findings.some(x=>x.code==="REPLAY_ONLY"),"replay labelled");
 check(Object.isFrozen(run().findings[0].evidence),"immutable");
}
test('COP-016A explicit assumption and local evidence limits',()=>cases((ok,l)=>assert.ok(ok,l)));
