// Reproduce Q009C using verified local source captures.
import {readFileSync} from "node:fs";
import {load2024} from "../q009a/load2024.mjs";
import {normalize,verifyCapture} from "../q005/compare.mjs";
import {targets} from "../q008a/alpha.mjs";
import {eventStudy,summarizeEvents} from "./quality.mjs";
const root=process.argv[2]??"research/helix",symbols=["BTCUSDT","ETHUSDT","SOLUSDT"];
const d24=symbols.map(s=>load2024(s,root+"/q006b"));
const d25=symbols.map(symbol=>({...normalize([1,2,3,4].map(q=>verifyCapture(JSON.parse(readFileSync(root+"/q004b/data/"+symbol+"-usdm-4h-2025-Q"+q+".json","utf8")))),symbol),symbol}));
const events=[...eventStudy(d24,2024,targets),...eventStudy(d25,2025,targets)];
console.log(JSON.stringify({summary:summarizeEvents(events),events},null,2));
