import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readiness} from "./readiness.mjs";
function checks(e){
 const r=readiness(e),empty=readiness({}),forged=readiness({ ...e,paperAuthorized:true,liveAuthorized:true,ownerApproved:true,historical:{...e.historical,fullNativeReplay:true},network:{...e.network,liveSocketCapture:true,network:{bothSocketsOpened:true}}});
 const bad=readiness({...e,historical:{...e.historical,differences:[{x:1}]}});
 return [["diagnostics present",r.diagnosticPasses===3],["six blocking gates",r.blockingGates===6],["no paper authority",r.status==="WAIT"&&!r.paperReady&&!r.paperAuthorized&&!r.liveAuthorized],["missing evidence fails closed",empty.diagnosticPasses===0&&empty.blockingGates===6],["inconsistent history rejected",bad.diagnosticPasses===2],["caller cannot authorize",!forged.paperReady&&!forged.paperAuthorized&&!forged.liveAuthorized],["no calibrated decision",r.selectedStrategy===null&&!r.independentValidation],["synthetic integration not real capture",r.gates.find(g=>g.id==="REAL_SYNCHRONIZED_CAPTURE").status==="BLOCKED"],["economic failure retained",r.gates.find(g=>g.id==="ECONOMIC_ELIGIBILITY").status==="BLOCKED"],["runtime unverified",r.gates.find(g=>g.id==="PAPER_RUNTIME_ACCEPTANCE").status==="BLOCKED"]];
}
const paths={"historical":"HELIX_Q013D_HISTORICAL_RECOMPUTATION_20261128.json","integration":"HELIX_Q013C_INTEGRATION_EVIDENCE_20261128.json","network":"HELIX_Q013A_NATIVE_NETWORK_EVIDENCE_20261128.json","economics":"HELIX_Q013E_ECONOMIC_ATTRIBUTION_RESULTS_20261128.json","prospective":"HELIX_Q012F_INDEPENDENT_EXPERIMENT_RESULTS_20261128.json"};
const e=Object.fromEntries(Object.entries(paths).map(([k,p])=>[k,JSON.parse(readFileSync(new URL("../../../docs/helix/"+p,import.meta.url),"utf8"))]));
for(const [name,pass] of checks(e))test(name,()=>assert.equal(pass,true));
