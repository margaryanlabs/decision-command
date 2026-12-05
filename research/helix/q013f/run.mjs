import {readFileSync} from "node:fs";
import {readiness} from "./readiness.mjs";
const paths={"historical":"HELIX_Q013D_HISTORICAL_RECOMPUTATION_20261128.json","integration":"HELIX_Q013C_INTEGRATION_EVIDENCE_20261128.json","network":"HELIX_Q013A_NATIVE_NETWORK_EVIDENCE_20261128.json","economics":"HELIX_Q013E_ECONOMIC_ATTRIBUTION_RESULTS_20261128.json","prospective":"HELIX_Q012F_INDEPENDENT_EXPERIMENT_RESULTS_20261128.json"};
const e=Object.fromEntries(Object.entries(paths).map(([k,p])=>[k,JSON.parse(readFileSync(new URL("../../../docs/helix/"+p,import.meta.url),"utf8"))]));
const r=readiness(e);console.log(JSON.stringify(r,null,2));if(!r.paperReady)process.exitCode=2;
