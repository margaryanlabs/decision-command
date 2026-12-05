// Settlement-only exposure diagnostic; not production risk enforcement.
export function sharedCapital(events,policy){
 const config={uncapped:{fraction:.1,cap:Infinity},capped:{fraction:.1,cap:.25},low:{fraction:1/30,cap:Infinity}}[policy];if(!config||!Array.isArray(events)||!events.length)throw Error("CONFIG");
 const ids=new Set(),times=new Set();for(const e of events){const k=e.symbol+":"+e.t;if(ids.has(k)||!["BCHUSDT","DOGEUSDT","NEARUSDT"].includes(e.symbol)||!Number.isSafeInteger(e.t)||e.exit!==e.t+3*86400000||![1,-1].includes(e.direction)||!Number.isFinite(e.netBps))throw Error("EVENT");ids.add(k);times.add(e.t);times.add(e.exit);}
 let eq=10000,peak=eq,dd=0,maxGross=0,maxAbsNet=0,maxConcurrent=0,scaled=0,capBreaches=0,minScale=1,totalPnl=0;const open=new Map(),path=[],fills=[];
 const exposure=()=>{const a=[...open.values()];return {gross:a.reduce((s,e)=>s+e.n,0),net:a.reduce((s,e)=>s+e.n*e.direction,0),concurrent:a.length};};
 function mark(){const e=exposure();maxGross=Math.max(maxGross,e.gross/eq);maxAbsNet=Math.max(maxAbsNet,Math.abs(e.net/eq));maxConcurrent=Math.max(maxConcurrent,e.concurrent);return e;}
 for(const t of [...times].sort((a,b)=>a-b)){
 const closing=[...open.values()].filter(e=>e.exit===t);let pnl=0;for(const e of closing){pnl+=e.n*e.netBps/10000;open.delete(e.symbol);}eq+=pnl;totalPnl+=pnl;if(!Number.isFinite(eq)||eq<=0)throw Error("EQUITY");peak=Math.max(peak,eq);dd=Math.max(dd,1-eq/peak);const before=mark();if(before.gross/eq>config.cap+1e-10)capBreaches++;
 const entering=events.filter(e=>e.t===t).sort((a,b)=>a.symbol.localeCompare(b.symbol));const desired=eq*config.fraction;const scale=entering.length?Math.min(1,Math.max(0,eq*config.cap-before.gross)/(desired*entering.length)):1;minScale=Math.min(minScale,scale);
 for(const e of entering){if(open.has(e.symbol))throw Error("SYMBOL_OVERLAP");if(scale<1-1e-10)scaled++;const n=desired*scale;if(n>0){open.set(e.symbol,{...e,n});fills.push({symbol:e.symbol,t,exit:e.exit,direction:e.direction,entryNotional:n,scale,netBps:e.netBps});}}
 const after=mark();if(after.gross>Math.max(before.gross,eq*config.cap)+1e-7)throw Error("ENTRY_CAP");path.push({t,equity:eq,settlementPnl:pnl,grossPct:100*after.gross/eq,netPct:100*after.net/eq,concurrent:after.concurrent,entries:entering.length,scale});
 }
 if(open.size||Math.abs(eq-10000-totalPnl)>1e-7)throw Error("ACCOUNTING");return {policy,netPct:(eq/10000-1)*100,realizedDDPct:100*dd,maxGrossPct:100*maxGross,maxAbsNetPct:100*maxAbsNet,maxConcurrent,scaled,capBreaches,minScale,events:events.length,funded:fills.length,totalPnl,path,fills};
}
