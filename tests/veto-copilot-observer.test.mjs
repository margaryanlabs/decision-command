import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCopilotObserver} from '../src/domain/veto-copilot-observer.mjs';
function cases(check){
 const t=1800000000000,step=3600000,a={scope:"BTC:1h:hyperliquid",close:t,step,fingerprint:"a",replay:false},b={...a,close:t+step,fingerprint:"b",previousFingerprint:"a"};
 const delta={status:"READY",earlierTime:t,currentTime:t+step,change:{directionBefore:"UP",directionAfter:"DOWN"}};
 const make=()=>{const x=createCopilotObserver();check(x.start(a,t+1,3600000),"start");return x};
 const x=make();let calls=0;const calc=()=>{calls++;return delta;};
 check(x.observe(a,t+2,calc).state==="WATCHING"&&calls===0,"duplicate no compute");
 // To test a future close before expiry, start near end of original candle period.
 const y=createCopilotObserver();check(y.start(a,t+step-100,3600000),"fresh anchor");
 check(y.observe(b,t+step+1,calc).events[0]?.after==="DOWN"&&calls===1,"native delta event");
 check(y.observe(b,t+step+2,calc).count===1&&calls===1,"no duplicate event");
 check(y.tick(t+2*step).state==="EXPIRED","expiry");
 check(make().observe({...a,fingerprint:"changed"},t+2,calc).state==="DATA_CORRECTED","correction");
 check(make().observe({...a,scope:"ETH"},t+2,calc).state==="SCOPE_CHANGED","scope");
 check(make().observe({...a,replay:true},t+2,calc).state==="DATA_UNAVAILABLE","replay");
 check(make().observe({...b,close:t+2*step},t+2,calc).state==="DATA_GAP","gap");
 check(make().stop().state==="STOPPED","stop");
 const overdue=createCopilotObserver();overdue.start(a,t+step-100,3600000);check(overdue.tick(t+step+180001).state==="DATA_UNAVAILABLE","overdue data");
 const z=createCopilotObserver();check(!z.start({...a,replay:true},t+1,60000),"replay start denied");
 check(!z.start(a,t+step+180001,60000),"stale start");
 check(!z.start(a,t+1,3600001),"duration bound");
 const w=createCopilotObserver();w.start(a,t+step-100,3600000);check(w.observe({...b,previousFingerprint:"wrong"},t+step+1,calc).state==="DATA_GAP","prior revision");
 const q=createCopilotObserver();q.start(a,t+step-100,3600000);check(q.observe(b,t+step+1,()=>({...delta,currentTime:t})).state==="DATA_UNAVAILABLE","delta cutoff");
}
test('COP-008A foreground observer',()=>cases((ok,l)=>assert.ok(ok,l)));
