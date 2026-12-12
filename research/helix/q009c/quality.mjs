// Q009C: price-only event study; no trade or execution authority.
export function breakoutQuality(bars,i,side){
 const fail=reason=>({status:"UNKNOWN",pass:false,reasons:[reason],liveAuthorized:false,paperAuthorized:false});
 if(!Array.isArray(bars)||!Number.isInteger(i)||i<73||i>bars.length||![1,-1].includes(side))return fail("INVALID_INPUT");
 const p=bars.slice(i-73,i),H4=14400000;
 if(p.length!==73||p.some((b,j)=>!Number.isSafeInteger(b.t)||(j&&b.t-p[j-1].t!==H4)||![b.open,b.high,b.low,b.close,b.volume].every(Number.isFinite)||Math.min(b.open,b.high,b.low,b.close)<=0||b.volume<0||b.low>Math.min(b.open,b.close)||b.high<Math.max(b.open,b.close,b.low)))return fail("INVALID_HISTORY");
 const last=p.at(-1),prior=p.slice(-13,-1),level=side===1?Math.max(...prior.map(x=>x.close)):Math.min(...prior.map(x=>x.close));
 const atr=p.slice(-14).reduce((s,b,j)=>{const prev=p[p.length-15+j].close;return s+Math.max(b.high-b.low,Math.abs(b.high-prev),Math.abs(b.low-prev));},0)/14;
 const vols=p.slice(-21,-1).map(b=>b.volume).sort((a,b)=>a-b),median=(vols[9]+vols[10])/2;
 if(!(atr>0&&median>0&&last.high>last.low))return fail("DEGENERATE_FEATURE");
 const features={excessAtr:side*(last.close-level)/atr,directionalCloseLocation:side===1?(last.close-last.low)/(last.high-last.low):(last.high-last.close)/(last.high-last.low),volumeRatio:last.volume/median,directionalReturn60:side*(last.close/p.at(-61).close-1)};
 if(!Object.values(features).every(Number.isFinite))return fail("INVALID_FEATURE");
 const reasons=[];if(features.excessAtr<.15)reasons.push("WEAK_BREAKOUT");if(features.directionalCloseLocation<.7)reasons.push("WEAK_CLOSE");if(features.volumeRatio<1.25)reasons.push("LOW_RELATIVE_VOLUME");if(features.directionalReturn60<=0)reasons.push("TREND_DISAGREEMENT");
 return {status:"RESEARCH_ONLY",pass:!reasons.length,reasons,features,liveAuthorized:false,paperAuthorized:false};
}
export function eventStudy(data,year,targets){
 const boundaries=[Date.UTC(year,0,1),Date.UTC(year,6,1),Date.UTC(year,9,1),Date.UTC(year+1,0,1)],names=["H1","Q3","Q4"],events=[];
 for(let w=0;w<3;w++){const bars=data.map(d=>d.bars.filter(b=>b.t>=boundaries[w]&&b.t<boundaries[w+1]));if(bars.length!==3||bars.some(b=>b.length!==bars[0].length))throw Error("Unsynchronized inputs");
 for(let i=78;i+6<bars[0].length;i+=6){if(bars.some(b=>b[i].t!==bars[0][i].t||b[i+6].t!==bars[0][i+6].t))throw Error("Unsynchronized event");
 const weights=targets(bars,[[],[],[]],i,"compression",bars[0][i].t);for(let j=0;j<3;j++){const side=Math.sign(weights[j]);if(!side)continue;const quality=breakoutQuality(bars[j],i,side),entry=bars[j][i].open,exit=bars[j][i+6].open;if(![entry,exit].every(x=>Number.isFinite(x)&&x>0))throw Error("Invalid event label");const grossBps=side*(exit/entry-1)*10000;events.push({year,window:names[w],symbol:data[j].symbol,decisionTime:bars[j][i].t,labelEndTime:bars[j][i+6].t,side,quality,grossBps,net20Bps:grossBps-20,net50Bps:grossBps-50});}}}
 return events;
}
export function summarizeEvents(events){
 const calc=a=>({n:a.length,meanGrossBps:a.length?a.reduce((s,e)=>s+e.grossBps,0)/a.length:null,meanNet20Bps:a.length?a.reduce((s,e)=>s+e.net20Bps,0)/a.length:null,meanNet50Bps:a.length?a.reduce((s,e)=>s+e.net50Bps,0)/a.length:null,positive20:a.filter(e=>e.net20Bps>0).length,positive50:a.filter(e=>e.net50Bps>0).length});
 const summary=a=>({all:calc(a),passed:calc(a.filter(e=>e.quality.pass)),rejected:calc(a.filter(e=>!e.quality.pass)),unknown:a.filter(e=>e.quality.status==="UNKNOWN").length,reasonCounts:Object.fromEntries([...new Set(a.flatMap(e=>e.quality.reasons))].map(r=>[r,a.filter(e=>e.quality.reasons.includes(r)).length]))});
 return {total:summary(events),byYear:[2024,2025].map(year=>({year,...summary(events.filter(e=>e.year===year)),windows:["H1","Q3","Q4"].map(window=>({window,...summary(events.filter(e=>e.year===year&&e.window===window))}))}))};
}
