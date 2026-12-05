import {test} from "node:test";
import assert from "node:assert/strict";
import {stability,advance} from "../research/helix/q011c/stability.mjs";
function checks(){
 const H=14400000,make=shift=>{const a=[{t:0,close:100}],b=[{t:0,close:100}];for(let i=1;i<=120;i++){const x=.005*Math.sin(i*1.7)+.002*Math.cos(i*.3),e=.0002*Math.sin(i*.77);a.push({t:i*H,close:a.at(-1).close*Math.exp(x)});b.push({t:i*H,close:b.at(-1).close*Math.exp(x*(i>90?shift:1)+e)});}return [a,b];};
 const [a,b]=make(1),[c,d]=make(3),t=121*H,s=stability(a,b,t),br=stability(c,d,t),o=(time,raw)=>({asOf:time,raw,reason:"TEST"}),s1=advance(null,o(t,"STABLE")),s2=advance(s1,o(t+H,"STABLE")),s3=advance(s2,o(t+2*H,"STABLE"));
 return [["stable",s.raw==="STABLE"],["beta break",br.raw==="BREAK"&&br.reason==="BETA_SHIFT"],["future invariant",JSON.stringify(s)===JSON.stringify(stability([...a,{t,close:99999}],[...b,{t,close:1}],t))],["missing bar",stability(a.slice(1),b,t).raw==="UNKNOWN"],["flat variance",stability(a.map(v=>({...v,close:100})),b,t).raw==="UNKNOWN"],["three confirmations",s1.gated==="WARMUP"&&s2.gated==="WARMUP"&&s3.gated==="STABLE"],["immediate break",advance(s3,o(t+3*H,"BREAK")).gated==="BREAK"],["immediate unknown",advance(s3,o(t+3*H,"UNKNOWN")).gated==="UNKNOWN"],["gap resets",advance(s3,o(t+4*H,"STABLE")).streak===1],["time regression",advance(s3,o(t+H,"STABLE")).gated==="UNKNOWN"],["no authorization",!s3.liveAuthorized&&!s3.paperAuthorized],["nonpositive relationship",stability(a,b.map(v=>({...v,close:1/v.close})),t).raw==="BREAK"],["unaligned boundary",stability(a,b,t+1).raw==="UNKNOWN"]];
}
for(const [name,pass] of checks())test(name,()=>assert.equal(pass,true));
