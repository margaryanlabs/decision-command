import {readFileSync} from "node:fs";
import {normalize,verifyCapture} from "../q005/compare.mjs";
import {runRegimeStudy} from "./regime.mjs";
const read=p=>JSON.parse(readFileSync(p,"utf8"));
const data=Object.fromEntries(["BTCUSDT","ETHUSDT","SOLUSDT"].map(s=>[s,normalize([1,2,3,4].map(q=>verifyCapture(read("research/helix/q004b/data/"+s+"-usdm-4h-2025-Q"+q+".json"))),s)]));
console.log(JSON.stringify(runRegimeStudy(data,read("docs/helix/HELIX_Q011B_REPLAY_RESULTS_20261128.json"),read("docs/helix/HELIX_Q011C_STABILITY_RESULTS_20261128.json")),null,2));
