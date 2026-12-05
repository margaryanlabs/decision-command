import {readFileSync} from "node:fs";
import {auditRegistry} from "./validation.mjs";
const read=p=>JSON.parse(readFileSync(p,"utf8"));
console.log(JSON.stringify(auditRegistry(read("docs/helix/HELIX_Q011E_ADAPTIVE_RESULTS_20261128.json"),read("docs/helix/HELIX_Q010F_FORWARD_CAPTURE_EVIDENCE_20261128.json")),null,2));
