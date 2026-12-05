// Capacity only; no return fields read.
export function capacity(recent,prior,ctx){
 const D=86400000,ok=(x,m)=>{if(!x)throw Error(m)},symbols=["BCHUSDT","DOGEUSDT","NEARUSDT"];
 ok(recent.classification==="Q040G_PREDECISION_REGIME_DIAGNOSTIC_COMPLETE_NO_ALPHA_ADMISSION"&&recent.executionAuthorized===false&&recent.result.rows.length===33&&prior.classification==="EXPLORATORY_POST_SELECTION_ONLY"&&prior.eligible===0&&prior.paperAuthorized===false&&prior.liveAuthorized===false,"RECEIPTS");
 ok(ctx.symbol==="BTCUSDT"&&ctx.start===Date.UTC(2023,10,29)&&ctx.end===Date.UTC(2026,10,1)&&ctx.klines.length===(ctx.end-ctx.start)/D,"CONTEXT");
 const btc=new Map(ctx.klines.map((r,i)=>{ok(r[0]===ctx.start+i*D&&r[6]===r[0]+D-1&&Number.isFinite(Number(r[4]))&&Number(r[4])>0,"BAR");return [r[0],Number(r[4])];}));
 const rows=[],keys=new Set();
 function add(year,id,symbol,t,exit,choice,conflict){ok(symbols.includes(symbol)&&Number.isSafeInteger(t)&&t%D===0&&exit===t+3*D&&new Date(t).getUTCFullYear()===year&&["WAIT","continuation","recovery"].includes(choice)&&typeof conflict==="boolean","EVENT");const k=symbol+"/"+t;ok(!keys.has(k),"DUPLICATE");keys.add(k);rows.push({year,id,symbol,t,exit,choice,conflict,changed:choice==="recovery"&&conflict});}
 for(const x of recent.result.rows)add(2023,x.id,x.symbol,x.t,x.t+3*D,x.features.choice,x.features.disagreement);
 const wins=prior.windows.filter(x=>x.clock==="t"&&x.bps===10);ok(wins.length===6,"WINDOWS");
 let count=0;for(const w of wins){ok(w.events.length===w.opportunities,"COUNT");for(const x of w.events){const c=btc.get(x.t-3*D),p=btc.get(x.t-10*D),b=btc.get(x.t-33*D);ok(c>0&&p>0&&b>0&&x.latestContextOpen===x.t-3*D&&Number.isFinite(x.shock)&&x.shock!==0,"CUTOFF");const trend=c/b-1,choice=Math.abs(trend)<.05?"WAIT":Math.sign(trend)===Math.sign(x.shock)?"continuation":"recovery";ok(Math.abs(trend-x.btcReturn)<1e-12&&choice===x.choice,"RULE");add(w.year,w.id,x.symbol,x.t,x.exit,choice,Math.sign(Math.log(c/p))*Math.sign(Math.log(p/b))<0);count++;}}
 ok(count===67&&rows.length===100,"TOTAL");
 function summarize(a){const changed=a.filter(x=>x.changed).sort((a,b)=>a.t-b.t||a.exit-b.exit);let clusters=0,end=-Infinity;for(const x of changed){if(x.t>=end){clusters++;end=x.exit;}else end=Math.max(end,x.exit);}return {opportunities:a.length,recovery:a.filter(x=>x.choice==="recovery").length,changed:changed.length,clusters};}
 const byYear=[2023,2024,2025,2026].map(year=>({year,...summarize(rows.filter(x=>x.year===year))}));const byWindow=[...new Set(rows.map(x=>x.year+"/"+x.id))].sort().map(k=>({window:k,...summarize(rows.filter(x=>x.year+"/"+x.id===k))}));
 return {classification:"CAPACITY_ONLY_EXPOSED",total:summarize(rows),byYear,byWindow,rows,executionAuthorized:false,holdoutActivated:false};
}
