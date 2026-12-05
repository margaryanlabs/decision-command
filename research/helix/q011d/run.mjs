import {readFileSync} from "node:fs";
import {evaluateEvidence} from "./probability.mjs";
const evidence=JSON.parse(readFileSync("docs/helix/HELIX_Q011B_REPLAY_RESULTS_20261128.json","utf8"));
console.log(JSON.stringify(evaluateEvidence(evidence),null,2));
