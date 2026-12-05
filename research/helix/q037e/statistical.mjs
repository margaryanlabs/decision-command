// Q037E development diagnostics only.
export function sensitivity(windows){
 const D=86400000,S=["BCHUSDT","DOGEUSDT","NEARUSDT"],P=["candidate","followBTC","reverseAdmitted","ownMomentum","cash"],scenarios=["actual","nominal"].flatMap(clock=>[10,25].flatMap(cost=>["cash","followBTC"].map(control=>({clock,cost,control})))),ok=(v,m)=>{if(!v)throw Error(m)},finite=Number.isFinite;
 const expected=[["2025/H1",Date.UTC(2025,0,1),Date.UTC(2025,6,1)],["2025/H2",Date.UTC(2025,6,1),Date.UTC(2026,0,1)],["2026/W1",Date.UTC(2026,0,1),Date.UTC(2026,6,1)],["2026/W2",Date.UTC(2026,6,1),Date.UTC(2026,10,1)]];
 ok(Array.isArray(windows)&&windows.length===4,"WINDOWS");const all=[];let active=0,activeGroups=0;
 windows.forEach((w,i)=>{const [id,start,end]=expected[i];ok(w.window===id&&w.start===start&&w.end===end&&Array.isArray(w.events),"WINDOW "+id);const map=new Map();
 for(const e of w.events){ok(e.window===id&&S.includes(e.symbol)&&Number.isSafeInteger(e.t)&&e.t%D===0&&e.t>=start&&e.exit===e.t+3*D&&e.exit<end&&typeof e.admitted==="boolean","EVENT");ok(e.directions&&P.every(p=>[-1,0,1].includes(e.directions[p]))&&e.directions.cash===0&&e.admitted===(e.directions.candidate!==0),"DIRECTION");
 for(const clock of ["actual","nominal"])for(const c of [10,25])for(const p of P){const o=e.outcomes?.[clock]?.[c]?.[p];ok(o&&[o.gross,o.funding,o.fee,o.net].every(finite)&&o.fee>=0&&Math.abs(o.gross+o.funding-o.fee-o.net)<1e-7&&(e.directions[p]!==0||[o.gross,o.funding,o.fee,o.net].every(x=>x===0)),"ECONOMICS");}
 const g=map.get(e.t)||[];ok(!g.some(x=>x.symbol===e.symbol),"DUPLICATE");g.push(e);map.set(e.t,g);if(e.admitted)active++;all.push(e);}
 const ts=[...map.keys()].sort((a,b)=>a-b);ts.forEach((t,j)=>{const g=map.get(t);ok(g.length===3&&(!j||t>=ts[j-1]+3*D),"GROUP");if(g.some(e=>e.admitted))activeGroups++;});});
 ok(all.length===186&&active===20&&activeGroups===15,"COUNTS");
 const delta=(e,s)=>e.outcomes[s.clock][s.cost].candidate.net-e.outcomes[s.clock][s.cost][s.control].net;
 function quantile(a,p){const x=(a.length-1)*p,i=Math.floor(x),f=x-i;return a[i]+f*(a[Math.min(i+1,a.length-1)]-a[i]);}
 const runs=[14,28].map(days=>{
 const blocks=windows.map(w=>Array.from({length:Math.ceil((w.end-w.start)/(days*D))},(_,i)=>{const events=w.events.filter(e=>Math.floor((e.t-w.start)/(days*D))===i);return {window:w.window,index:i,n:events.length,sums:scenarios.map(s=>events.reduce((a,e)=>a+delta(e,s),0))};}));
 const flat=blocks.flat();ok(flat.reduce((a,b)=>a+b.n,0)===all.length,"BLOCK_PARTITION");let seed=3705000+days;const next=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};
 const draws=scenarios.map(()=>[]);let zero=0;
 for(let i=0;i<4096;i++){let n=0;const sums=scenarios.map(()=>0);for(const w of blocks)for(let j=0;j<w.length;j++){const b=w[Math.floor(next()*w.length)];n+=b.n;b.sums.forEach((s,k)=>sums[k]+=s);}if(!n){zero++;continue;}sums.forEach((s,k)=>draws[k].push(s/n));}
 return {days,blocks:flat.length,emptyBlocks:flat.filter(b=>!b.n).length,draws:4096,zeroCountDraws:zero,results:scenarios.map((s,k)=>{const a=draws[k].sort((x,y)=>x-y);const best=flat.filter(b=>b.sums[k]>0).sort((a,b)=>b.sums[k]-a.sums[k]||a.window.localeCompare(b.window)||a.index-b.index).slice(0,3);const n=all.length-best.reduce((s,b)=>s+b.n,0),sum=flat.reduce((s,b)=>s+b.sums[k],0);return {...s,original:sum/all.length,p025:quantile(a,.025),median:quantile(a,.5),p975:quantile(a,.975),fractionPositive:a.filter(x=>x>0).length/a.length,withoutTop3:best.length===3&&n>0?(sum-best.reduce((s,b)=>s+b.sums[k],0))/n:null,remainingN:n};})};});
 return {classification:"DESCRIPTIVE_RESAMPLING_ONLY",n:all.length,active,activeGroups,runs,holdoutActivated:false,executionAuthorized:false};
}
export function holm(family){
 if(!Array.isArray(family)||!family.length||family.some(x=>!x||typeof x.id!=="string"||!x.id||!Number.isFinite(x.p)||x.p<0||x.p>1)||new Set(family.map(x=>x.id)).size!==family.length)throw Error("INVALID_FAMILY");
 const s=family.slice().sort((a,b)=>a.p-b.p||a.id.localeCompare(b.id));let prev=0;const out=s.map((x,i)=>{prev=Math.min(1,Math.max(prev,(s.length-i)*x.p));return {id:x.id,p:x.p,adjusted:prev}});return {classification:"ARITHMETIC_ONLY_VALIDITY_NOT_ATTESTED",results:out,executionAuthorized:false};
}
