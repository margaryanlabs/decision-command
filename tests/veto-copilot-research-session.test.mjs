import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createResearchSession} from '../src/domain/veto-copilot-research-session.mjs';
function cases(check){
 const t=1800000000000,c={symbol:"BTC",interval:"5m",asOf:t+1,replaying:false,result:{status:"READY",lastCloseTime:t,latestPrice:100,direction:"UP"}},p={status:"READY_LOCAL",source:"Hyperliquid/candleSnapshot",sliceKey:"a",scope:{venue:"hyperliquid",market_type:"perp",instrument:"BTC",timeframe:"5m",anchor_close_ms:t+1,replay:false},focus:null};
 const review={status:"LOCAL_REVIEW",asOf:t+1,sliceKey:"a",source:p.source,assumption:"NEUTRAL",decision:"WAIT",grantsExecutionAuthority:false,findings:[]};
 const make=()=>{const x=createResearchSession();check(x.start(p,c,t+2,"session"),"start");return x;};
 const x=make();check(!x.capture(p,{...c,symbol:"ETH"},t+3,"WAIT",review),"foreign context symbol");check(x.capture(p,c,t+3,"WAIT",review),"capture");check(!x.capture(p,c,t+4,"WAIT",review),"duplicate");
 check(x.capture(p,c,t+5,"NO_TRADE",review),"explicit decision change");
 check(x.snapshot().checkpoints[1].revisionNote==="SAME_CLOSE_NEW_CHECKPOINT","same close");
 check(Object.isFrozen(x.snapshot().checkpoints[0].blindCodes),"immutable");
 check(!x.capture(p,c,t+6,"BUY",review),"no trade");
 check(!x.capture(p,c,t+6,"WAIT",{...review,source:"wrong"}),"no foreign review");
 check(x.reconcile({...p,scope:{...p.scope,instrument:"ETH"}},t+7).state==="CONTEXT_CHANGED","scope changed");
 check(!x.capture(p,c,t+8,"WAIT",review),"no resurrection");
 check(make().reconcile(p,t+3600002).state==="EXPIRED","expiry");
 check(make().finish().state==="FINISHED","manual finish");
 const y=make();for(let i=0;i<12;i++){check(y.capture(p,c,t+3+i,i%2?"WAIT":"NO_TRADE",review),"bounded capture");}check(!y.capture(p,c,t+20,"CONTINUE_RESEARCH",review)&&y.snapshot().state==="CAPACITY","capacity");
 const z=createResearchSession();check(!z.start({...p,scope:{...p.scope,replay:true}},c,t+2,"x"),"replay");
 y.clear();check(y.snapshot()===null,"discard");
}
test('COP-019A explicit research session',()=>cases((ok,l)=>assert.ok(ok,l)));
