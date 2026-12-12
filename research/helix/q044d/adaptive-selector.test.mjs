import assert from "node:assert/strict";
import {adaptiveObservation} from "./adaptive-selector.mjs";
import {H,SCOPE} from "../q044c/early-regime.mjs";
const t=Date.parse("2026-12-03T12:00:00Z");
function fixture(sign,oiSign=1){
 const rows=Array.from({length:65},(_,i)=>{const c=200+sign*i;return {t:t-(66-i)*H,availableAt:t-(64-i)*H,scope:SCOPE,o:c,h:c+.1,l:c-.1,c}});
 const samples=rows.map((r,i)=>({scope:SCOPE,at:r.t+H,availableAt:r.availableAt,close:r.c,oiBase:200+oiSign*i}));
 const funding=[{scope:SCOPE,at:t-6*H,availableAt:t-5*H,rate:.0001}];
 return {rows,crisisInput:{scope:SCOPE,samples,funding}};
}
function run(input){let previous=null,out;for(let cutoff=t-2*H;cutoff<=t;cutoff+=H){out=adaptiveObservation({...input,cutoff,previous});previous=out.regimeState;}return out;}
const down=fixture(-1),up=fixture(1),good=run(down);
assert.equal(good.mode,"SHORT_RESEARCH");
assert.equal(good.earlyWarning,true);
assert.equal(good.executionDecision,"WAIT");
assert.equal(good.selectedStrategy,null);
assert.equal(good.alphaAuthorized,false);
assert.equal(good.paperAuthorized,false);
assert.equal(good.liveAuthorized,false);
assert.equal(good.executionPolicyUnchanged,true);
assert.equal(run(up).mode,"LONG_RESEARCH");
assert.equal(adaptiveObservation({...down,cutoff:t,previous:null}).mode,"DEFENSIVE");
assert.equal(adaptiveObservation({...up,cutoff:t,previous:null}).mode,"WAIT");
assert.equal(run({...down,crisisInput:{...down.crisisInput,funding:[]}}).mode,"WAIT");
assert.equal(run({...down,crisisInput:{...down.crisisInput,scope:"WRONG"}}).mode,"VETO");
assert.equal(run({...down,rows:down.rows.slice(-10)}).mode,"WAIT");
assert.equal(run({...down,crisisInput:{...down.crisisInput,samples:down.crisisInput.samples.map(r=>r.at===t-H?{...r,close:r.close+1}:r)}}).reason,"PRICE_LINEAGE_MISMATCH");
assert.equal(adaptiveObservation({...down,cutoff:t+1}).mode,"VETO");
assert.equal(run({...up,crisisInput:{...up.crisisInput,samples:up.crisisInput.samples.map(r=>r.at===t-H?{...r,availableAt:t+H}:r)}}).mode,"WAIT");
assert.equal(run({...down,crisisInput:{...down.crisisInput,samples:[...down.crisisInput.samples,{...down.crisisInput.samples.at(-1),at:t+H,availableAt:t+2*H,close:1}]}}).mode,good.mode);
assert.equal(run(fixture(-1,-1)).mode,"SHORT_RESEARCH");
assert.equal(run({...down,crisisInput:{...down.crisisInput,samples:[]}}).regimeState.stable,"UNKNOWN");
