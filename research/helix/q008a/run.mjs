// Reproduce Q-008A with verified Q-004B capture files.
import { readFileSync } from "node:fs";
import { normalize, verifyCapture } from "../q005/compare.mjs";
import { runAlpha } from "./alpha.mjs";
const root=process.argv[2]??"research/helix/q004b/data";
const data=["BTCUSDT","ETHUSDT","SOLUSDT"].map(symbol=>normalize([1,2,3,4].map(q=>verifyCapture(JSON.parse(readFileSync(root+"/"+symbol+"-usdm-4h-2025-Q"+q+".json","utf8")))),symbol));
const result=runAlpha(data);
console.log(JSON.stringify({classification:"REUSED_HISTORICAL_DIAGNOSTIC_ONLY",...result,windows:result.windows.map(w=>({...w,costs:w.costs.map(c=>({...c,methods:Object.fromEntries(Object.entries(c.methods).map(([k,{curve,...v}])=>[k,v]))}))}))},null,2));
