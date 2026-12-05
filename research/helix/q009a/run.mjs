// Reproduce Q009A additional historical diagnostic using hash-verified 2024 source.
import { load2024 } from "./load2024.mjs";
import { simulate } from "../q005/compare.mjs";
import { evaluateComparison } from "../q006a/validate.mjs";
import { simulateAlpha } from "../q008a/alpha.mjs";
import { simulateCostAware } from "../q008b/cost.mjs";
const data=["BTCUSDT","ETHUSDT","SOLUSDT"].map(s=>load2024(s,process.argv[2]??"research/helix/q006b"));
const bounds=[Date.UTC(2024,0,1),Date.UTC(2024,6,1),Date.UTC(2024,9,1),Date.UTC(2025,0,1)],names=["research","validation","finalDiagnostic"],single=["cash","trend","momentum","breakout","reversion","ensemble","orchestrator"],multi=["cash","crossMomentum","relativeReversal","fundingDispersion","compression","adaptiveTrend"];
const individual=data.map(d=>({symbol:d.symbol,windows:bounds.slice(0,-1).map((s,i)=>({name:names[i],start:s,endExclusive:bounds[i+1],costScenarios:[10,25].map(bps=>({bpsPerSide:bps,rules:Object.fromEntries(single.map(m=>[m,simulate(d.bars.filter(b=>b.t>=s&&b.t<bounds[i+1]),d.events.filter(e=>e.t>=s&&e.t<bounds[i+1]),m,bps)]))}))}))})).map(evaluateComparison);
let baselineMatches=0;
const portfolio=bounds.slice(0,-1).map((s,i)=>{const bars=data.map(d=>d.bars.filter(b=>b.t>=s&&b.t<bounds[i+1])),events=data.map(d=>d.events.filter(e=>e.t>=s&&e.t<bounds[i+1]));return {name:names[i],start:s,endExclusive:bounds[i+1],costs:[10,25].map(bps=>({bpsPerSide:bps,rows:Object.fromEntries(multi.map(m=>{const a=simulateAlpha(bars,events,m,bps),base=simulateCostAware(bars,events,m,bps,false),guard=simulateCostAware(bars,events,m,bps,true);if(JSON.stringify(a.curve)!==JSON.stringify(base.curve))throw Error("baseline mismatch");baselineMatches++;const {curve:bc,...b}=base,{curve:gc,...g}=guard;return [m,{base:b,guard:g}];}))}))};});
const registry=multi.slice(1).map(method=>{const reasons=[];for(const w of portfolio)for(const c of w.costs){const g=c.rows[method].guard;if(g.netReturnPct<=0)reasons.push(w.name+":"+c.bpsPerSide+":NONPOSITIVE_NET");if(g.nonzeroDecisions<30)reasons.push(w.name+":"+c.bpsPerSide+":INSUFFICIENT_DECISIONS");}return {method,diagnosticGatePassed:!reasons.length,reasons,decision:"RESEARCH_ONLY_NO_PROMOTION"};});
console.log(JSON.stringify({classification:"ADDITIONAL_PUBLIC_HISTORY_NOT_INDEPENDENT_HOLDOUT",baselineMatches,individual,portfolio,registry},null,2));
