import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {attribute} from "./attribution.mjs";
function checks(e){
 const good=attribute(e),copy=()=>JSON.parse(JSON.stringify(e)),bad=fn=>{const x=copy();fn(x);try{attribute(x);return false}catch{return true}};
 return [["18 windows",good.rows.length===18],["6 pooled hypotheses",good.pooled.length===6],["opposite symmetry",good.rows.every((r,i)=>i%2===0?Math.abs(r.preCostMeanBps+good.rows[i+1].preCostMeanBps)<1e-8:true)],["cost monotonic",good.rows.every(r=>r.net25MeanBps<r.net10MeanBps)],["break-even sign",good.rows.every(r=>r.preCostMeanBps>0?r.breakEvenBpsPerSide>0:r.breakEvenBpsPerSide===null)],["bad net rejected",bad(x=>x.results[0].windows[0].costs[0].reversion.netCumulativeBps+=1)],["bad fee rejected",bad(x=>x.results[0].windows[0].costs[1].continuation.feesBps+=1)],["bad funding rejected",bad(x=>x.results[0].windows[0].costs[0].reversion.fundingBps+=1)],["wrong cost rejected",bad(x=>x.results[0].windows[0].costs[0].bps=9)],["wrong period rejected",bad(x=>x.results[0].windows[0].start+=1)],["wrong count rejected",bad(x=>x.results[0].windows[0].eventCount++)],["no authority",good.status==="WAIT"&&!good.paperAuthorized&&!good.liveAuthorized&&good.probability===null]];
}
const e=JSON.parse(readFileSync(new URL("../../../docs/helix/HELIX_Q011B_REPLAY_RESULTS_20261128.json",import.meta.url),"utf8"));
for(const [name,pass] of checks(e))test(name,()=>assert.equal(pass,true));
