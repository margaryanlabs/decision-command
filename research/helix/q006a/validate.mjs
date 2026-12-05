// Q-006A: offline descriptive validation, no trade authority.
import {runComparison,verifyCapture} from "../q005/compare.mjs";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
export function blockInterval(curve,seed=20261128){
 const n=curve?.length??0,block=42,reps=4000;
 if(n<block*4||!Array.isArray(curve)||curve.some(x=>!Number.isFinite(x)||x<=0))return {status:"INSUFFICIENT_OR_INVALID",n};
 const r=curve.map((x,i)=>(x/(i?curve[i-1]:10000)-1)*10000);
 if(r.some(x=>!Number.isFinite(x))||r.every(x=>x===r[0]))return {status:"DEGENERATE",n};
 const sums=Array.from({length:n},(_,i)=>{let s=0;for(let j=0;j<block;j++)s+=r[(i+j)%n];return s;});
 const full=Math.floor(n/block),tail=n%block,ts=Array.from({length:n},(_,i)=>{let s=0;for(let j=0;j<tail;j++)s+=r[(i+j)%n];return s;});
 let state=seed>>>0;const rnd=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
 const means=Array.from({length:reps},()=>{let s=0;for(let j=0;j<full;j++)s+=sums[Math.floor(rnd()*n)];if(tail)s+=ts[Math.floor(rnd()*n)];return s/n;}).sort((a,b)=>a-b);
 const quant=p=>means[Math.floor(p*(reps-1))],round=x=>Number(x.toFixed(8));
 return {status:"DESCRIPTIVE_ONLY",n,block,reps,seed,meanBps:round(r.reduce((s,x)=>s+x,0)/n),lower95Bps:round(quant(.025)),upper95Bps:round(quant(.975)),adjustedLowerBps:round(quant(.05/18))};
}
export function summarizeRule(r){const {curve,trades,...metrics}=r;return {...metrics,interval:blockInterval(curve)};}
export function screening(w){const a=w?.base,b=w?.stress;return !!a&&!!b&&a.tradeCount>=50&&b.tradeCount>=50&&a.netReturnPct>0&&b.netReturnPct>0&&a.interval?.status==="DESCRIPTIVE_ONLY"&&a.interval.lower95Bps>0;}
export function challenge(windows,prospective=false){
 const reasons=[];if(!Array.isArray(windows)||windows.length!==3)return {status:"REJECTED",reasons:["MISSING_WINDOWS"],liveAuthorized:false,paperAuthorized:false};
 let total=0;for(const w of windows){const a=w.base,b=w.stress,n=w.name;if(!a||!b){reasons.push(n+":MISSING_COST_SCENARIO");continue;}total+=a.tradeCount;if(!Number.isFinite(a.tradeCount)||!Number.isFinite(b.tradeCount)||a.tradeCount<50||b.tradeCount<50)reasons.push(n+":INSUFFICIENT_TRADES");if(!(a.netReturnPct>0&&b.netReturnPct>0))reasons.push(n+":NONPOSITIVE_NET_OR_COST_STRESS");if(!(a.expectancyUsd>0&&b.expectancyUsd>0))reasons.push(n+":NONPOSITIVE_EXPECTANCY");}
 if(total<150)reasons.push("AGGREGATE_SAMPLE_TOO_SMALL");
 const final=windows[2].base;if(!(final?.maxCloseDrawdownPct>=0&&final.maxCloseDrawdownPct<=8&&windows[2].stress?.maxCloseDrawdownPct>=0&&windows[2].stress.maxCloseDrawdownPct<=8))reasons.push("DRAWDOWN_LIMIT_OR_UNKNOWN");
 if(final?.interval?.status!=="DESCRIPTIVE_ONLY"||!(final.interval.adjustedLowerBps>0))reasons.push("ADJUSTED_LOWER_BOUND_NOT_POSITIVE");
 // A caller boolean is not evidence or authorization; this offline module cannot approve promotion.
 if(prospective!==true)reasons.push("NO_INDEPENDENT_PROSPECTIVE_EVIDENCE");else reasons.push("PROSPECTIVE_EVIDENCE_REQUIRES_EXTERNAL_VERIFICATION");
 return {status:"REJECTED",reasons,totalBaseTrades:total,liveAuthorized:false,paperAuthorized:false};
}
export function evaluateComparison(result){
 const methods=["trend","momentum","breakout","reversion","ensemble","orchestrator"];
 const windows=result.windows;
 const registry=methods.map(method=>{const ws=windows.map(w=>({name:w.name,base:summarizeRule(w.costScenarios[0].rules[method]),stress:summarizeRule(w.costScenarios[1].rules[method])}));return {id:result.symbol+":"+method+":Q005",method,windows:ws,decision:challenge(ws)};});
 const walkForward=[1,2].map(i=>{const eligible=registry.filter(r=>r.windows.slice(0,i).every(screening)).map(r=>({method:r.method,score:r.windows.slice(0,i).reduce((s,w)=>s+w.base.netReturnPct,0)/i})).sort((a,b)=>b.score-a.score||a.method.localeCompare(b.method));const selected=eligible[0]?.method??"cash";const next=windows[i].costScenarios[0].rules[selected];return {window:windows[i].name,priorWindows:i,eligible,selected,observedNextNetReturnPct:next.netReturnPct,classification:"RETROSPECTIVE_PSEUDO_FORWARD"};});
 return {symbol:result.symbol,registry,walkForward,champion:null,defensiveReference:"cash",liveAuthorized:false,paperAuthorized:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){const root=process.argv[2]??"research/helix/q004b/data";console.log(JSON.stringify(["BTCUSDT","ETHUSDT","SOLUSDT"].map(symbol=>evaluateComparison(runComparison([1,2,3,4].map(q=>verifyCapture(JSON.parse(readFileSync(root+"/"+symbol+"-usdm-4h-2025-Q"+q+".json","utf8")))),symbol))),null,2));}
