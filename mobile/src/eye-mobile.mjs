export const EYE_ORIGIN="https://vetointelligence.com";
export const TOPICS=Object.freeze(["ALL","CRYPTO","MACRO","EQUITIES","ENERGY","GEOPOLITICS"]);
export const MOBILE_SYMBOLS=Object.freeze(["BTC","ETH","SOL"]);
export function toggleWatch(list,symbol){
 if(!MOBILE_SYMBOLS.includes(symbol))return list;
 return list.includes(symbol)?list.filter(x=>x!==symbol):[...list,symbol];
}
export function spotHandoff(symbol){return MOBILE_SYMBOLS.includes(symbol)?symbol+"USDT":null}
export function selectRows(report,query="",watch=null){
 const rows=report?.markets??[];
 const q=String(query).trim().toUpperCase();
 return rows.filter(row=>(!watch||watch.includes(row.symbol))&&(!q||row.symbol.toUpperCase().includes(q)));
}
export function sourceFreshness(report,load,now=Date.now()){
 if(load==="loading")return "loading";
 if(load==="timeout"||load==="cancelled")return report&&report.status!=="UNAVAILABLE"?"retained":load;
 if(load==="error"||!report||report.status==="UNAVAILABLE")return "unavailable";
 if(report.upstreamStatus==="LAST_GOOD_UPSTREAM_UNAVAILABLE")return "cached";
 const age=now-report.observedAt;
 if(!Number.isFinite(age)||age< -60000||age>180000)return "stale";
 return report.status==="PARTIAL"?"partial":"recent";
}
export function projectContext(raw,readReceipts,now=Date.now()){
 if(!raw||typeof raw!=="object"||!Number.isSafeInteger(raw.asOf)||raw.asOf<=0||raw.asOf>now+60000)return null;
 const receipts=readReceipts(raw.sourceReceipts,raw.asOf);
 if(!Array.isArray(receipts)||receipts.length===0)return null;
 // Do not retain article titles, social messages, sentiment or entire response.
 return {asOf:raw.asOf,receipts:receipts.map(x=>({id:x.id,status:x.status,checkedAt:x.checkedAt,acceptedCount:x.acceptedCount,licensing:x.licensing}))};
}
export async function readEye(kind,fetcher,decode,signal,symbol){
 if(!["market","context"].includes(kind)||signal?.aborted)return null;
 const path=kind==="market"?"/api/eye-lite-market":"/api/eye-lite-context";
 const query=kind==="market"&&MOBILE_SYMBOLS.includes(symbol)?"?symbol="+symbol:"";
 try{
 const response=await fetcher(EYE_ORIGIN+path+query,{method:"GET",credentials:"omit",redirect:"error",cache:"no-store",headers:{Accept:"application/json"},signal});
 if(signal?.aborted||response.status!==200)return null;
 const body=await response.json();if(signal?.aborted)return null;
 const result=decode(body);return signal?.aborted?null:result;
 }catch{return null}
}

// Each source finishes independently. A timed out or cancelled generation cannot publish later.
export function eyeSourceRequestState(previous,event){
 if(event==='start')return {market:'loading',context:'loading'};
 if(!previous)return null;
 if(event==='timeout'||event==='cancelled')return Object.fromEntries(['market','context'].map(k=>[k,previous[k]==='loading'?event:previous[k]]));
 if(event?.kind!=='market'&&event?.kind!=='context')return previous;
 if(previous[event.kind]!=='loading'||!['ready','error'].includes(event.state))return previous;
 return {...previous,[event.kind]:event.state};
}
export function eyeContextFreshness(context,load,now=Date.now()){
 if(load==='loading')return 'loading';
 if(!context||!Number.isSafeInteger(context.asOf)||!Number.isSafeInteger(now)||context.asOf>now)return load==='timeout'||load==='cancelled'?load:'unavailable';
 if(load!=='ready')return 'retained';
 return now-context.asOf>360000?'stale':'recent';
}
