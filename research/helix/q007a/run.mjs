// Reproduce Q-007A research allocation replay using committed Q-004B captures.
import { readFileSync } from "node:fs";
import { normalize, runComparison, verifyCapture } from "../q005/compare.mjs";
import { replay } from "./portfolio.mjs";
const root=process.argv[2]??"research/helix/q004b/data";
const symbols=["BTCUSDT","ETHUSDT","SOLUSDT"];
const data=symbols.map(symbol=>{
 const captures=[1,2,3,4].map(q=>verifyCapture(JSON.parse(readFileSync(root+"/"+symbol+"-usdm-4h-2025-Q"+q+".json","utf8"))));
 return {market:normalize(captures,symbol).bars,comparison:runComparison(captures,symbol)};
});
const results=[];
for(let i=0;i<3;i++){
 const w=data[0].comparison.windows[i],bars=data.map(x=>x.market.filter(b=>b.t>=w.start&&b.t<w.endExclusive)),costs=[];
 for(let j=0;j<2;j++){
  const curves=data.map(x=>x.comparison.windows[i].costScenarios[j].rules.orchestrator.curve);
  const modes=Object.fromEntries(["cash","static","dynamic"].map(m=>{const {history,...v}=replay(bars,curves,m);return [m,v]}));
  costs.push({bpsPerSide:w.costScenarios[j].bpsPerSide,modes});
 }
 results.push({name:w.name,start:w.start,endExclusive:w.endExclusive,costs});
}
console.log(JSON.stringify({classification:"ALLOCATION_REPLAY_NOT_ORDER_LEVEL_PORTFOLIO_BACKTEST",results},null,2));
