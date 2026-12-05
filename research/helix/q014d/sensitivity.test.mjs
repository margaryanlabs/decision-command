import {test} from "node:test";
import assert from "node:assert/strict";
import {executionSensitivity} from "./sensitivity.mjs";
function checks(){
 const book={E:100,T:99,lastUpdateId:1,bids:Array.from({length:20},(_,i)=>[(99.99-i*.01).toFixed(2),"100"]),asks:Array.from({length:20},(_,i)=>[(100.01+i*.01).toFixed(2),"100"])};
 const r=executionSensitivity("BTCUSDT",book),row=r.sweeps.find(x=>x.targetMidNotional===50000&&x.side==="BUY"),small=r.sweeps[0],near=(a,b)=>Math.abs(a-b)<1e-7;
 const tiny={...book,asks:book.asks.map(([p])=>[p,"0.001"])},wide={...book,asks:book.asks.map((_,i)=>[(101+i*.01).toFixed(2),"100"]),bids:book.bids.map((_,i)=>[(99-i*.01).toFixed(2),"100"])};
 const broken=executionSensitivity("BTCUSDT",tiny),w=executionSensitivity("BTCUSDT",wide);
 return [["six fixed sweeps",r.sweeps.length===6],["mid reference",near(r.mid,100)],["small full at touch",small.scenarios[0].status==="FULL_DISPLAYED_PROXY"&&near(small.scenarios[0].depthBps,0)],["stress increases depth cost",row.scenarios[1].depthBps>row.scenarios[0].depthBps],["decomposition",r.sweeps.every(x=>x.scenarios.every(s=>near(s.touchBps+s.depthBps,s.adverseBps)))],["partial has no full target cost",broken.sweeps[0].scenarios.every(s=>s.status==="INSUFFICIENT_BOUNDED_DEPTH"&&s.fullTargetCostUsd===null)],["no extrapolation beyond price bound",w.sweeps.every(x=>x.scenarios.every(s=>s.filledQty===0&&s.vwap===null))],["stress capacity monotonic",broken.sweeps.every(x=>x.scenarios[1].filledQty<=x.scenarios[0].filledQty)],["wrong symbol rejected",executionSensitivity("UNKNOWN",book).reason==="BOOK_IDENTITY"],["unsorted book rejected",executionSensitivity("BTCUSDT",{...book,asks:[...book.asks].reverse()}).reason==="BOOK_LEVELS"],["crossed book rejected",executionSensitivity("BTCUSDT",{...book,asks:book.asks.map((_,i)=>[(99+i*.01).toFixed(2),"100"])}).reason==="CROSSED_OR_INVALID_BOOK"],["nonpositive size rejected",executionSensitivity("BTCUSDT",{...book,asks:book.asks.map(([p])=>[p,"0"])}).reason==="BOOK_LEVELS"],["no authority",r.status==="WAIT"&&!r.paperAuthorized&&!r.liveAuthorized&&!r.fillVerified]];
}
for(const [name,pass] of checks())test(name,()=>assert.equal(pass,true));
