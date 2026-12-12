import {readFileSync} from "node:fs";
import {normalize,verifyCapture} from "../q005/compare.mjs";
import {pairDiagnostic} from "../q011a/statistical.mjs";
import {runStudy} from "./stability.mjs";
const data=Object.fromEntries(["BTCUSDT","ETHUSDT","SOLUSDT"].map(symbol=>[symbol,normalize([1,2,3,4].map(q=>verifyCapture(JSON.parse(readFileSync("research/helix/q004b/data/"+symbol+"-usdm-4h-2025-Q"+q+".json","utf8")))),symbol)]));
console.log(JSON.stringify(runStudy(data,pairDiagnostic),null,2));
