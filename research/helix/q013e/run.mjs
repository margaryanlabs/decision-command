import {readFileSync} from "node:fs";
import {attribute} from "./attribution.mjs";
console.log(JSON.stringify(attribute(JSON.parse(readFileSync("docs/helix/HELIX_Q011B_REPLAY_RESULTS_20261128.json","utf8"))),null,2));
