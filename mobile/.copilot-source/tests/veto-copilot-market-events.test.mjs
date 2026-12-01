import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collectObserverEvents} from '../src/domain/veto-copilot-market-events.mjs';
function cases(check){
 const from=1800000000000,to=from+300000,source="Hyperliquid/candleSnapshot",scope="BTC:5m";
 const obj={kind:"structure_event",symbol:"BTC",interval:"5m",source,asOf:to+1,confirmedAt:to,id:"bos",price:105,state:"CONFIRMED",label:"BOS_UP",anchors:[{time:from,confirmedAt:from,price:100},{time:to,confirmedAt:to,price:105}],candleRefs:[from,to]};
 const context={symbol:"BTC",interval:"5m",asOf:to+1,replaying:false,result:{status:"READY",lastCloseTime:to,rows:[{closeTime:from,close:99},{closeTime:to,close:105}]},objects:[obj]};
 const delta={status:"READY",earlierTime:from,currentTime:to,change:{directionAfter:"DOWN"},before:{atr14:10},after:{atr14:13},levelEvents:[{kind:"ADDED",side:"support",before:null,after:{price:90}},{kind:"NO_LONGER_DETECTED",side:"resistance",before:{price:110},after:null}]};
 const run=(c=context,d=delta)=>collectObserverEvents(d,c,scope,source);
 const e=run();check(e.map(x=>x.kind).join(",")==="BOS_CONFIRMED,DIRECTION_DISAGREEMENT,ATR_CHANGE,LEVEL_ADDED,LEVEL_NO_LONGER_DETECTED","native taxonomy");
 check(e[0].objectId==="bos"&&e[0].to===to&&Object.isFrozen(e[0]),"evidence binding");
 check(run({...context,objects:[{...obj,state:"CANDIDATE",label:"SHIFT? UP"}]})[0].kind==="SHIFT_CANDIDATE","candidate");
 check(!run({...context,objects:[{...obj,state:"CONFIRMED",label:"SHIFT? UP"}]}).some(x=>x.kind==="BOS_CONFIRMED"),"no false confirmed shift");
 for(const patch of [{source:"Binance/klines"},{confirmedAt:from},{asOf:to+2},{candleRefs:[to+1,to]},{price:106},{anchors:[{time:from,confirmedAt:to,price:100},obj.anchors[1]]}]){
  check(!run({...context,objects:[{...obj,...patch}]}).some(x=>x.objectId),"reject invalid evidence "+JSON.stringify(patch));
 }
 check(run({...context,replaying:true}).length===0,"replay blocked");
 check(run(context,{...delta,currentTime:to+1}).length===0,"wrong cutoff");
 check(run({...context,objects:[obj,obj]}).filter(x=>x.kind==="BOS_CONFIRMED").length===1,"dedup");
 check(!run(context,{...delta,after:{atr14:11}}).some(x=>x.kind==="ATR_CHANGE"),"below threshold");
 check(!run(context,{...delta,before:{atr14:0}}).some(x=>x.kind==="ATR_CHANGE"),"zero ATR");
 check(run(context,{...delta,levelEvents:Array.from({length:20},(_,i)=>({kind:"ADDED",side:"support",before:null,after:{price:i+1}}))}).length===8,"bounded");
}
test('COP-009A market event projection',()=>cases((ok,l)=>assert.ok(ok,l)));
