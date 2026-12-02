import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectEyeContext} from '../src/domain/veto-copilot-eye-context.mjs';
function cases(check){
 const t=1800000000000,p={status:"READY_LOCAL",scope:{replay:false,anchor_close_ms:t-1000}};
 const raw={asOf:t,storage:"PROCESS_MEMORY",decision:"WAIT",authorizesTrade:false,crossDomainJoin:false,world:{asOf:t,capturedAt:t-500,state:"OBSERVED",items:[],predictiveEvidence:false,marketImpactVerified:false},narrative:null,divergence:null};
 const run=(r=raw,x=p,n=t+1)=>projectEyeContext(r,x,n);
 check(run().sections[0].retainedCount===0,"observed zero");
 check(run().sections[0].relation==="AFTER_CHART_CUTOFF","not known at candle");
 check(run().sections[1].retainedCount===null,"absence not zero");
 check(run().historicalJoin===false&&run().causalAttribution===false&&run().tradeAuthorized===false,"no join");
 check(run(raw,{...p,scope:{...p.scope,replay:true}}).reason==="CONTEXT","replay");
 check(run(raw,p,t+120001).reason==="REPORT","stale read");
 check(run({...raw,asOf:t+2000}).reason==="REPORT","future read");
 check(run({...raw,crossDomainJoin:true}).reason==="REPORT","foreign semantics");
 check(run({...raw,world:{...raw.world,capturedAt:t+1}}).sections[0].state==="UNAVAILABLE","future capture");
 check(run({...raw,world:{...raw.world,state:"STALE"}}).sections[0].retainedCount===null,"stale not zero");
 check(run({...raw,world:{...raw.world,marketImpactVerified:true}}).sections[0].state==="UNAVAILABLE","impact claim");
 check(run({...raw,world:{...raw.world,items:[{availableAt:t-500,baselineAt:t-1000}]}}).sections[0].retainedCount===1,"retained item");
 check(Object.isFrozen(run().sections[0]),"immutable");
}
test('COP-021A current reference clock and coverage',()=>cases((ok,l)=>assert.ok(ok,l)));
