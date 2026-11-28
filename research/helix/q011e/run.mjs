import {readFileSync} from "node:fs";
import {report} from "./selector.mjs";
const evidence=JSON.parse(readFileSync("docs/helix/HELIX_Q011B_REPLAY_RESULTS_20261128.json","utf8"));
console.log(JSON.stringify(report(evidence),null,2));
