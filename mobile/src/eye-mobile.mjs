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
 if(!["market","context"].includes(kind))return null;
 const path=kind==="market"?"/api/eye-lite-market":"/api/eye-lite-context";
 const query=kind==="market"&&MOBILE_SYMBOLS.includes(symbol)?"?symbol="+symbol:"";
 try{
 const response=await fetcher(EYE_ORIGIN+path+query,{method:"GET",credentials:"omit",redirect:"error",cache:"no-store",headers:{Accept:"application/json"},signal});
 if(response.status!==200)return null;
 return decode(await response.json());
 }catch{return null}
}
