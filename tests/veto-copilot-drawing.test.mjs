import {test} from 'node:test';
import assert from 'node:assert/strict';
import {proposeNativeDrawing,acceptNativeDrawing} from '../src/domain/veto-copilot-drawing.mjs';
function cases(check){
 const t=1800000000000,base={status:"READY_LOCAL",scope:{replay:false,anchor_close_ms:t+300001},remote:"REFERENCE_ONLY",sliceKey:"BTC:5m:one",source:"Hyperliquid/candleSnapshot",focus:{kind:"OBJECT",id:"level",objectKind:"support_zone",state:"ACTIVE",price:100,confirmedAt:t+300000,anchors:[{time:t,price:99,confirmedAt:t+300000}],candleRefs:[t],evidenceRefs:["ref"]}};
 const p=proposeNativeDrawing(base);
 check(p?.kind==="horizontal"&&p.points[0].price===100&&p.points[0].time===t,"native cluster center");
 check(Object.isFrozen(p)&&Object.isFrozen(p.points[0]),"immutable");
 check(acceptNativeDrawing(p,base)?.objectId==="level","exact admission");
 check(acceptNativeDrawing({...p,points:[{time:t,price:999}]},base)===null,"injected geometry");
 check(acceptNativeDrawing(p,{...base,sliceKey:"other"})===null,"stale context");
 check(acceptNativeDrawing({...p,extra:true},base)===null,"extra field");
 check(proposeNativeDrawing({...base,scope:{...base.scope,replay:true}})===null,"replay");
 check(proposeNativeDrawing({...base,focus:{...base.focus,state:"BROKEN"}})===null,"broken");
 check(proposeNativeDrawing({...base,focus:{...base.focus,state:"CANDIDATE"}})===null,"candidate");
 check(proposeNativeDrawing({...base,focus:{...base.focus,objectKind:"structure_event"}})===null,"unsupported");
 const anchors=[{time:t,price:99,confirmedAt:t},{time:t+300000,price:105,confirmedAt:t+300000}];
 const trend={...base,focus:{...base.focus,objectKind:"trendline",anchors}};
 check(proposeNativeDrawing(trend)?.kind==="trendline","trend");
 check(proposeNativeDrawing({...trend,focus:{...trend.focus,anchors:anchors.slice().reverse()}})===null,"time order");
 check(proposeNativeDrawing({...trend,focus:{...trend.focus,anchors:[anchors[0],{...anchors[1],confirmedAt:t+600000}]}})===null,"future");
 check(proposeNativeDrawing({...trend,focus:{...trend.focus,objectKind:"fibonacci"}})?.kind==="fibonacci","fib");
 check(proposeNativeDrawing({...trend,focus:{...trend.focus,objectKind:"fibonacci",anchors:[anchors[0],{...anchors[1],price:99}]}})===null,"degenerate fib");
 check(proposeNativeDrawing({...base,focus:{kind:"CANDLE"}})===null,"point not drawing");
}
test('COP-015A native drawing proposal',()=>cases((ok,l)=>assert.ok(ok,l)));
