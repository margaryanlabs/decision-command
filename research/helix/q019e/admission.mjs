// Q019E: offline REST snapshot audit only. Never admits WebSocket replay or trading.
export function auditSnapshots(observations){
 const symbols=["BTCUSDT","ETHUSDT","SOLUSDT"];
 const base={classification:"REST_DIAGNOSTIC_ONLY",status:"WAIT",sourceVerified:false,temporalReplayAuthorized:false,paperAuthorized:false,liveAuthorized:false,eligible:0};
 const fail=(reason,index)=>({...base,ok:false,reason,index});
 const canon=v=>Array.isArray(v)?v.map(canon):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])])):v;
 const clock=x=>Number.isSafeInteger(x)&&x>0;
 const decimal=x=>typeof x==="string"&&/^\d+(?:\.\d+)?$/.test(x)&&Number.isFinite(+x)&&+x>0;
 const validLevels=(a,dir)=>Array.isArray(a)&&a.length===20&&a.every((r,i)=>Array.isArray(r)&&r.length===2&&r.every(decimal)&&(!i||dir*(+r[0]-+a[i-1][0])>0));
 if(!Array.isArray(observations)||!observations.length||observations.length>20000)return fail("INVALID_OBSERVATIONS",null);
 const seen=new Map(),last=new Map(),rows=[];
 for(let i=0;i<observations.length;i++){
 const o=observations[i],b=o?.book,s=o?.symbol;
 if(!symbols.includes(s)||!b||!clock(b.E)||!clock(b.T)||b.T>b.E||!clock(b.lastUpdateId)||!validLevels(b.bids,-1)||!validLevels(b.asks,1)||!(+b.asks[0][0]>+b.bids[0][0]))return fail("INVALID_BOOK",i);
 const k=s+":"+b.lastUpdateId,fp=JSON.stringify(canon(b)),prev=last.get(s);
 if(seen.has(k)){
 if(seen.get(k)!==fp)return fail("CONFLICTING_UPDATE_ID",i);
 rows.push({index:i,symbol:s,updateId:b.lastUpdateId,classification:"DUPLICATE_EXCLUDED"});continue;
 }
 if(prev&&(b.lastUpdateId<=prev.lastUpdateId||b.E<prev.E||b.T<prev.T))return fail("BOOK_REGRESSION",i);
 seen.set(k,fp);last.set(s,b);
 rows.push({index:i,symbol:s,updateId:b.lastUpdateId,classification:"UNIQUE_SNAPSHOT_ONLY"});
 }
 const bySymbol=symbols.map(symbol=>({symbol,unique:rows.filter(r=>r.symbol===symbol&&r.classification==="UNIQUE_SNAPSHOT_ONLY").length,duplicates:rows.filter(r=>r.symbol===symbol&&r.classification==="DUPLICATE_EXCLUDED").length}));
 return {...base,ok:true,reason:"REST_NOT_SYNCHRONIZED_WEBSOCKET",uniqueSnapshots:seen.size,duplicates:rows.length-seen.size,bySymbol,rows};
}
