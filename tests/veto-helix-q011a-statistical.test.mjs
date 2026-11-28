import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pairDiagnostic,adaptiveResearchDecision} from '../research/helix/q011a/statistical.mjs';
function runChecks(pairDiagnostic,adaptiveResearchDecision){
 const H=14400000,N=122,asOf=N*H;
 const a=[{t:0,close:100}],b=[{t:0,close:100}];
 for(let i=1;i<N;i++){const x=.006*Math.sin(i*1.7)+.002*Math.cos(i*.33),e=.001*Math.cos(i*2.1)+(i===N-1?.015:0);a.push({t:i*H,close:a.at(-1).close*Math.exp(x)});b.push({t:i*H,close:b.at(-1).close*Math.exp(1.1*x+e)});}
 const d=pairDiagnostic(a,b,asOf);
 const checks=[
 ["detect synthetic residual",d.reason==="RESIDUAL_ANOMALY_UNVALIDATED"&&d.z>2],
 ["causal fit boundary",d.fitThrough===asOf-H&&d.observedThrough===asOf],
 ["future invariant",JSON.stringify(d)===JSON.stringify(pairDiagnostic([...a,{t:asOf,close:99999}],[...b,{t:asOf,close:1}],asOf))],
 ["reject missing bar",pairDiagnostic(a.filter((_,i)=>i!==42),b,asOf).status==="WAIT"],
 ["reject invalid close",pairDiagnostic(a,b.map((v,i)=>i===20?{...v,close:0}:v),asOf).status==="WAIT"],
 ["reject flat variance",pairDiagnostic(a.map(v=>({...v,close:100})),b,asOf).reason==="DEGENERATE_VARIANCE"],
 ["reject duplicate time",pairDiagnostic(a.map((v,i)=>i===20?{...v,t:19*H}:v),b,asOf).status==="WAIT"],
 ["reject unaligned clock",pairDiagnostic(a,b,asOf+1).status==="WAIT"],
 ["rank anomaly without authorization",adaptiveResearchDecision([{...d,pair:"BTC/ETH",liveAuthorized:true,paperAuthorized:true}]).researchCandidates.length===1&&adaptiveResearchDecision([{...d,pair:"BTC/ETH"}]).selectedStrategy===null],
 ["reject fake score",adaptiveResearchDecision([{...d,z:Infinity}]).researchCandidates.length===0],
 ["no probability or authority",adaptiveResearchDecision([d]).probability===null&&adaptiveResearchDecision([d]).liveAuthorized===false&&adaptiveResearchDecision([d]).paperAuthorized===false]
 ];
 return checks;
}
for(const [name,passed] of runChecks(pairDiagnostic,adaptiveResearchDecision))test(name,()=>assert.equal(passed,true));
