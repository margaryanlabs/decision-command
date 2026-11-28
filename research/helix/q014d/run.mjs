import {readFileSync} from "node:fs";
import {executionSensitivity} from "./sensitivity.mjs";
const e=JSON.parse(readFileSync(new URL("../../../docs/helix/HELIX_Q012C_REST_OBSERVATION_RESULTS_20261128.json",import.meta.url),"utf8"));
if(e.classification!=="REAL_PUBLIC_REST_OBSERVATIONS_NOT_FORWARD_TAPE"||e.samples.length!==3||e.samples.some((s,i)=>s.symbol!==["BTCUSDT","ETHUSDT","SOLUSDT"][i]||s.request.book.symbol!==s.symbol||s.request.book.limit!==20))throw Error("SOURCE_IDENTITY");
const r=e.samples.map(s=>executionSensitivity(s.symbol,s.book));if(r.some(x=>!x.sweeps))throw Error("REJECTED_BOOK");console.log(JSON.stringify(r,null,2));
