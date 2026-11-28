import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {createObservation} from "../q010f/observation.mjs";
import {study} from "../q012d/alpha.mjs";
import {admit} from "./selector.mjs";
export function admitFile(path){const raw=readFileSync(path);if(raw.length>64*1024*1024||raw.some(b=>b>127))return {ok:false,reason:"INVALID_RAW_BYTES"};const manifest=JSON.parse(readFileSync(path+".manifest.json","utf8"));return admit(raw.toString("ascii"),manifest,s=>createHash("sha256").update(s,"ascii").digest("hex"),createObservation,study);}
