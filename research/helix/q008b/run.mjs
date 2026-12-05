// Reproduce Q008B cost/turnover diagnostic from verified Q004B captures.
import { readFileSync } from "node:fs";
import { normalize, verifyCapture } from "../q005/compare.mjs";
import { simulateAlpha } from "../q008a/alpha.mjs";
import { simulateCostAware } from "./cost.mjs";
const root=process.argv[2]??"research/helix/q004b/data";
const data=["BTCUSDT","ETHUSDT","SOLUSDT"].map(symbol=>normalize([1,2,3,4].map(q=>verifyCapture(JSON.parse(readFileSync(root+"/"+symbol+"-usdm-4h-2025-Q"+q+".json","utf8")))),symbol));
const methods=["cash","crossMomentum","relativeReversal","fundingDispersion","compression","adaptiveTrend"],bounds=[Date.UTC(2025,0,1),Date.UTC(2025,6,1),Date.UTC(2025,9,1),Date.UTC(2026,0,1)],windows=[];
let baselineMatches=0;
for(let i=0;i<3;i++){const s=bounds[i],end=bounds[i+1],bars=data.map(d=>d.bars.filter(b=>b.t>=s&&b.t<end)),events=data.map(d=>d.events.filter(e=>e.t>=s&&e.t<end)),costs=[];
 for(const bps of [10,25]){const rows={};for(const m of methods){const a=simulateAlpha(bars,events,m,bps),base=simulateCostAware(bars,events,m,bps,false),guard=simulateCostAware(bars,events,m,bps,true);if(JSON.stringify(a.curve)!==JSON.stringify(base.curve))throw Error("Baseline mismatch "+m);baselineMatches++;const {curve:bc,...b}=base,{curve:gc,...g}=guard;rows[m]={base:b,guard:g,turnoverReductionPct:b.turnoverUsd?Number((100*(1-g.turnoverUsd/b.turnoverUsd)).toFixed(6)):null};}costs.push({bpsPerSide:bps,rows});}
 windows.push({name:["research","validation","finalDiagnostic"][i],start:s,endExclusive:end,costs});}
console.log(JSON.stringify({classification:"REUSED_HISTORICAL_TURNOVER_DIAGNOSTIC_ONLY",baselineMatches,windows},null,2));
