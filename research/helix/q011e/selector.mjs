export function rankPrior(e,asOf){
 const H=14400000,bounds=[Date.UTC(2025,0,1),Date.UTC(2025,6,1),Date.UTC(2025,9,1),Date.UTC(2026,0,1)],pairs=["BTCUSDT/ETHUSDT","BTCUSDT/SOLUSDT","ETHUSDT/SOLUSDT"];
 if(!Number.isSafeInteger(asOf)||asOf%H||asOf<bounds[0]||e?.classification!=="RETROSPECTIVE_DIAGNOSTIC_NOT_VALIDATED"||!Array.isArray(e.results)||e.results.length!==3)throw Error("INVALID_REGISTRY");
 const completed=bounds.slice(1).filter(t=>t<=asOf).length;
 const rows=pairs.flatMap((pair,j)=>{
 const p=e.results[j];if(p?.pair!==pair||!Array.isArray(p.windows)||p.windows.length<completed)throw Error("INVALID_PAIR");
 const prior=p.windows.slice(0,completed);
 prior.forEach((w,i)=>{if(w?.start!==bounds[i]||w.end!==bounds[i+1]||!Number.isSafeInteger(w.eventCount)||w.eventCount<0||!Array.isArray(w.costs)||w.costs.length!==2||w.costs[0].bps!==10||w.costs[1].bps!==25)throw Error("INVALID_PRIOR_WINDOW");});
 return ["reversion","continuation"].map(direction=>{
 const reasons=[],means=[],models=[10,25].map((bps,k)=>{
 let n=0,wins=0;
 prior.forEach((w,i)=>{const m=w.costs[k][direction],count=w.eventCount;
 if(m?.count!==count||!Number.isFinite(m.netCumulativeBps))throw Error("INVALID_COUNT");
 if(count===0){if(m.winRatePct!==null||m.netMeanBps!==null||m.netCumulativeBps!==0)throw Error("INVALID_EMPTY");}
 else{if(!Number.isFinite(m.winRatePct)||m.winRatePct<0||m.winRatePct>100||!Number.isFinite(m.netMeanBps))throw Error("INVALID_METRIC");const win=Math.round(count*m.winRatePct/100);if(Math.abs(win*100/count-m.winRatePct)>1e-6||Math.abs(m.netMeanBps*count-m.netCumulativeBps)>(count+1)*1e-6)throw Error("INCONSISTENT_METRIC");wins+=win;n+=count;means.push(m.netMeanBps);}
 if(count<(i===0?30:20))reasons.push(`${i}:${bps}:INSUFFICIENT_SAMPLE`);
 if(!(m.netMeanBps>0))reasons.push(`${i}:${bps}:NONPOSITIVE_EXPECTANCY`);
 });
 return {bps,n,wins,internalPredictiveFrequency:n?(wins+1)/(n+2):null};
 });
 if(completed===0)reasons.push("NO_COMPLETED_WINDOW");
 return {pair,direction,eligible:reasons.length===0,scoreBps:means.length?Math.min(...means):null,models,reasons};
 });
 });
 const ranked=rows.filter(x=>x.eligible).sort((a,b)=>b.scoreBps-a.scoreBps||a.pair.localeCompare(b.pair)||a.direction.localeCompare(b.direction));
 return {asOf,completed,rows,ranked};
}
export function selectResearch(e,asOf,observations,risk){
 const result=(reason,extra={})=>({status:"WAIT",reason,researchCandidate:null,selectedStrategy:null,probability:null,liveAuthorized:false,paperAuthorized:false,...extra});
 let ranking;try{ranking=rankPrior(e,asOf);}catch{return result("INVALID_EVIDENCE");}
 if(!ranking.ranked.length)return result("NO_ECONOMICALLY_ELIGIBLE_CANDIDATE",{completedWindows:ranking.completed});
 const known=["BTCUSDT","ETHUSDT","SOLUSDT"];
 if(risk?.asOf!==asOf||risk.halted!==false||!Number.isFinite(risk.currentGross)||risk.currentGross<0||!Number.isFinite(risk.proposedGross)||risk.proposedGross<=0||risk.currentGross+risk.proposedGross>.25+1e-12||!Array.isArray(risk.exposedSymbols)||risk.exposedSymbols.some(x=>!known.includes(x)))return result("RISK_SNAPSHOT_VETO");
 if(!Array.isArray(observations))return result("MARKET_OBSERVATION_MISSING");
 const rejected=[];
 for(const c of ranking.ranked){
 const matches=observations.filter(o=>o?.pair===c.pair);
 if(matches.length!==1){rejected.push({pair:c.pair,direction:c.direction,reason:"MISSING_OR_DUPLICATE_OBSERVATION"});continue;}
 const o=matches[0],d=o.diagnostic,s=o.regime;
 if(o.asOf!==asOf||d?.asOf!==asOf||s?.asOf!==asOf||d.status!=="RESEARCH_ONLY"||d.reason!=="RESIDUAL_ANOMALY_UNVALIDATED"||!Number.isFinite(d.z)||Math.abs(d.z)<2||!Number.isFinite(d.beta)||d.beta<=0||!Number.isFinite(d.correlation)||d.correlation<.6||d.correlation>1||s.gated!=="STABLE"||s.streak!==3){rejected.push({pair:c.pair,direction:c.direction,reason:"MARKET_OR_REGIME_VETO"});continue;}
 if(c.pair.split("/").some(x=>risk.exposedSymbols.includes(x))){rejected.push({pair:c.pair,direction:c.direction,reason:"EXISTING_LEG_EXPOSURE"});continue;}
 return result("NO_INDEPENDENT_VALIDATION",{researchCandidate:{pair:c.pair,direction:c.direction,scoreBps:c.scoreBps,classification:"RESEARCH_ONLY_NOT_TRADE_SELECTION"},rejected});
 }
 return result("ALL_CANDIDATES_VETOED",{rejected});
}
export function report(e){
 return [Date.UTC(2025,6,1),Date.UTC(2025,9,1),Date.UTC(2026,0,1)].map(t=>{const r=rankPrior(e,t);return {asOf:t,completedWindows:r.completed,eligibleCount:r.ranked.length,rows:r.rows,decision:selectResearch(e,t,[],null)};});
}
