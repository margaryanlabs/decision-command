// Offline path attribution, no strategy selection.
export function attribute(windows,raws){
 const H=3600000,S=["BTCUSDT","ETHUSDT","SOLUSDT"],P=["candidate","priceOnly"],ok=(v,m)=>{if(!v)throw Error(m)},close=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-7;
 ok(windows.length===2&&raws.length===2,"WINDOWS");
 const rows=[];
 for(let wi=0;wi<2;wi++){
 const w=windows[wi].result,r=raws[wi],start=Date.UTC(2026,10,wi===0?3:13),end=start+240*H;
 ok(w.start===start&&w.end===end&&r.startTime===start&&r.endTime===end-1&&w.events.length===87&&r.inputs.length===3&&new Set(r.inputs.map(x=>x.symbol)).size===3,"WINDOW");
 const seen=new Set();
 for(const s of S){const a=r.inputs.find(x=>x.symbol===s);ok(a&&a.errors.length===0&&a.klines.length===240&&a.funding.length===30,"SOURCE");a.klines.forEach((x,i)=>ok(x.length===12&&x[0]===start+i*H&&x[6]===start+(i+1)*H-1&&[1,2,3,4].every(k=>Number.isFinite(Number(x[k]))&&Number(x[k])>0)&&Number(x[2])>=Math.max(Number(x[1]),Number(x[3]),Number(x[4]))&&Number(x[3])<=Math.min(Number(x[1]),Number(x[2]),Number(x[4])),"BAR"));a.funding.forEach((x,i)=>ok(x.symbol===s&&x.rateType==="Regular"&&Number.isSafeInteger(x.fundingTime)&&Math.abs(x.fundingTime-(start+i*8*H))<=60000&&(!i||x.fundingTime>a.funding[i-1].fundingTime)&&Number.isFinite(Number(x.fundingRate))&&Number(x.markPrice)>0,"FUNDING"));
 for(const e of w.events.filter(x=>x.symbol===s)){const idx=(e.t-start)/H,k=e.t+"/"+s;ok(!seen.has(k)&&Number.isInteger(idx)&&idx>=9&&(idx-9)%8===0&&e.exit===e.t+6*H&&e.exit<end&&e.window===w.window,"EVENT");seen.add(k);ok(!a.funding.some((x,i)=>x.fundingTime>e.t&&x.fundingTime<=e.exit||start+i*8*H>e.t&&start+i*8*H<=e.exit),"FUNDING_HOLD");
 const prices=Array.from({length:7},(_,i)=>Number(a.klines[idx+i][1])),entry=prices[0],paths={};
 for(const p of P){const d=e.dirs[p];ok([-1,0,1].includes(d),"DIRECTION");const q=d/entry,turn=prices.map(z=>Math.abs(q)*(entry+z)),gross=prices.map(z=>q*(z-entry)*10000),segments=gross.slice(1).map((z,i)=>z-gross[i]);ok(close(segments.reduce((a,b)=>a+b,0),gross[6]),"PATH");
 for(const c of [10,25]){const o=e.outcomes[c][p];ok(close(gross[6],o.gross)&&close(turn[6]*c,o.fee)&&close(gross[6]-turn[6]*c,o.net)&&o.funding===0,"RECONCILE");}
 paths[p]={direction:d,segments,gross,turn};}
 rows.push({window:w.window,symbol:s,t:e.t,paths});}}
 ok(seen.size===87,"COVERAGE");}
 ok(rows.length===174&&rows.filter(x=>x.paths.candidate.direction).length===49,"COUNTS");
 function summary(a,p){const active=a.filter(x=>x.paths[p].direction),sum=(items,fn)=>items.reduce((s,x)=>s+fn(x),0),mean=(items,fn)=>items.length?sum(items,fn)/items.length:null;const path=Array.from({length:6},(_,i)=>{let j=i+1;return {hour:j,segmentGross:mean(a,x=>x.paths[p].segments[i]),cumulativeGross:mean(a,x=>x.paths[p].gross[j]),activeGross:mean(active,x=>x.paths[p].gross[j]),net10:mean(a,x=>x.paths[p].gross[j]-10*x.paths[p].turn[j]),net25:mean(a,x=>x.paths[p].gross[j]-25*x.paths[p].turn[j]),activeNet10:mean(active,x=>x.paths[p].gross[j]-10*x.paths[p].turn[j])}});
 const groups=[...new Set(a.map(x=>x.t))].map(t=>({t,gross:sum(a.filter(x=>x.t===t),x=>x.paths[p].gross[6])})).filter(x=>x.gross>0).sort((x,y)=>y.gross-x.gross||x.t-y.t);const drop=new Set(groups.slice(0,3).map(x=>x.t)),trim=a.filter(x=>!drop.has(x.t)),be=items=>{let g=sum(items,x=>x.paths[p].gross[6]),t=sum(items,x=>x.paths[p].turn[6]);return g>0&&t>0?g/t:null};
 return {n:a.length,active:active.length,path,breakEvenPerSide:be(a),trimmedBreakEvenPerSide:groups.length>=3?be(trim):null,trimmedGross:groups.length>=3?mean(trim,x=>x.paths[p].gross[6]):null,removedGroups:Math.min(3,groups.length)};}
 return {classification:"POST_SELECTION_PATH_DIAGNOSTIC_ONLY",pooled:Object.fromEntries(P.map(p=>[p,summary(rows,p)])),windows:["W1","W2"].map(w=>({window:w,policies:Object.fromEntries(P.map(p=>[p,summary(rows.filter(x=>x.window===w),p)]))})),executionAuthorized:false,holdoutActivated:false};
}
