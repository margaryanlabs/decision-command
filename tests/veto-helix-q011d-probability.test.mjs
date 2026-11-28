import {test} from "node:test";
import assert from "node:assert/strict";
import {readOutcome,fitOutcome,scoreOutcome,evaluateEvidence} from "../research/helix/q011d/probability.mjs";
function checks(){
 const x=readOutcome({count:30,winRatePct:66.666667,netMeanBps:3,netCumulativeBps:90},30),f=fitOutcome(x),s=scoreOutcome(f,{n:20,wins:14,mean:5}),bad=fn=>{try{fn();return false}catch{return true}};
 return [["reconstruct integer wins",x.wins===20],["smoothing",f.internalPredictiveFrequency===21/32],["interval bounds",f.wilsonIID[0]>=0&&f.wilsonIID[1]<=1&&f.wilsonIID[0]<20/30&&f.wilsonIID[1]>20/30],["Brier score",s.brier<.25],["log loss",s.logLoss<Math.log(2)],["zero wins remains finite",fitOutcome({n:30,wins:0,mean:-5}).internalPredictiveFrequency===1/32],["all wins remains finite",fitOutcome({n:30,wins:30,mean:5}).internalPredictiveFrequency===31/32],["reject inconsistent wins",bad(()=>readOutcome({count:30,winRatePct:67,netMeanBps:3,netCumulativeBps:90},30))],["reject inconsistent net",bad(()=>readOutcome({count:30,winRatePct:66.666667,netMeanBps:3,netCumulativeBps:91},30))],["empty train abstains",fitOutcome({n:0,wins:0,mean:null})===null],["empty evaluation abstains",scoreOutcome(f,{n:0,wins:0,mean:null})===null],["no evaluation update",f.internalPredictiveFrequency===21/32&&scoreOutcome(f,{n:30,wins:0,mean:-5}).brier===(21/32)**2],["reject wrong dates",bad(()=>evaluateEvidence({classification:"RETROSPECTIVE_DIAGNOSTIC_NOT_VALIDATED",results:[{pair:"BTCUSDT/ETHUSDT",windows:[]},{},{}]}))]];
}
for(const [name,pass] of checks())test(name,()=>assert.equal(pass,true));
