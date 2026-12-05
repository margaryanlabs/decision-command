// Q036A: archived opportunity sample feasibility, not a new strategy or backtest.
export function capacity(a){
 const D=86400000,S=["BCHUSDT","DOGEUSDT","NEARUSDT"],start=Date.UTC(2024,0,1),end=Date.UTC(2026,10,1),L=(Date.UTC(2027,5,1)-Date.UTC(2026,11,1))/D;
 const ok=(v,m)=>{if(!v)throw Error(m)};
 ok(a.classification==="EXPLORATORY_POST_SELECTION_ONLY"&&a.windows.length===24,"SOURCE");
 const groups=new Map();
 for(const w of a.windows){const key=w.bps+"/"+w.clock;const g=groups.get(key)||[];ok(Array.isArray(w.events)&&w.events.length===w.opportunities,"WINDOW");for(const e of w.events){ok(S.includes(e.symbol)&&Number.isSafeInteger(e.t)&&e.t%D===0&&e.t>=start&&e.exit===e.t+3*D&&e.exit<end&&Number.isFinite(e.btcReturn)&&Number.isFinite(e.shock)&&e.shock!==0&&e.latestContextOpen===e.t-3*D,"EVENT");const neutral=Math.abs(e.btcReturn)<.05;ok(e.choice===(neutral?"WAIT":Math.sign(e.btcReturn)===Math.sign(e.shock)?"continuation":"recovery"),"REGIME");g.push({symbol:e.symbol,t:e.t,exit:e.exit,neutral,year:w.year,window:w.id,shock:e.shock,btcReturn:e.btcReturn});}groups.set(key,g);}
 ok(groups.size===4,"SCENARIOS");
 const sort=g=>g.sort((a,b)=>a.t-b.t||a.symbol.localeCompare(b.symbol));
 const base=sort(groups.get("25/t"));ok(base.length===67&&new Set(base.map(e=>e.symbol+"/"+e.t)).size===67,"UNIQUE");
 for(const g of groups.values())ok(JSON.stringify(sort(g))===JSON.stringify(base),"SCENARIO_DIVERGENCE");
 const clusters=rows=>{let n=0,last=-Infinity;for(const e of rows){if(e.t>=last)n++;last=Math.max(last,e.exit);}return n;};
 const describe=rows=>{const n=rows.filter(e=>e.neutral);return {all:rows.length,neutral:n.length,neutralClusters:clusters(n),maximumCandidateAdditions:n.length,upperBoundCountGates:n.length>=30&&clusters(n)>=20};};
 const windows=[];for(let t=start;t+L*D<=end;t+=D){const r=base.filter(e=>e.t>=t&&e.exit<t+L*D);windows.push({start:new Date(t).toISOString().slice(0,10),endExclusive:new Date(t+L*D).toISOString().slice(0,10),...describe(r)});}
 const max=k=>Math.max(...windows.map(w=>w[k])), median=k=>{const n=windows.map(w=>w[k]).sort((a,b)=>a-b),i=Math.floor(n.length/2);return n.length%2?n[i]:(n[i-1]+n[i])/2;};
 const maxima=Object.fromEntries(["all","neutral","neutralClusters"].map(k=>[k,{max:max(k),median:median(k),firstWindow:windows.find(w=>w[k]===max(k))}]));
 return {classification:"ARCHIVED_SCHEDULE_CAPACITY_NOT_Q035C_REPLAY",archive:describe(base),years:[2024,2025,2026].map(year=>({year,...describe(base.filter(e=>e.year===year))})),originalWindows:[...new Set(base.map(e=>e.year+"/"+e.window))].map(id=>({id,...describe(base.filter(e=>e.year+"/"+e.window===id))})),rolling:{lengthDays:L,windows:windows.length,maxima,passesUpperBound:windows.filter(w=>w.upperBoundCountGates).length,allWindows:windows},gates:{neutral:30,additions:15,neutralClusters:20},executionAuthorized:false,holdoutActivated:false};
}
