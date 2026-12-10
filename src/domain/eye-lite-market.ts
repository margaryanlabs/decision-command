/** Public read-only Hyperliquid context for VETO Eye. Observations, not signals. */
export type EyeMarketSymbol=string;
/** Real perpetuals available in Hyperliquid; this is not spot or TradFi coverage. */
export const EYE_MARKETS= ["BTC","ETH","SOL","HYPE","XRP","DOGE","BNB","SUI"] as const;
export const EYE_UNIVERSE_LIMIT=60;
export type EyeVolatilityReceipt={
 schema:"EYE_VOLATILITY_RECEIPT_V1";source:"Hyperliquid/candleSnapshot";symbol:string;
 requestedAt:number;receivedAt:number;firstCloseAt:number;lastCloseAt:number;returnCount:24;
 value:number;decodedTextSha256:string;windowSha256:string;receiptSha256:string;
 rightsStatus:"UNREVIEWED";providerAttested:false;
};
export type EyeMarketSnapshot={
 volatilityReceipt?:EyeVolatilityReceipt;
 symbol:EyeMarketSymbol;markPx:number;change24hPct:number;volume24hUsd:number;
 openInterestUsd:number;fundingRate:number;realizedVol24hPct:number|null;
 priceObservedAt:number;volObservedAt:number|null;
};
export type EyeMarketSourceReceipt={
 schema:"EYE_BASE_SOURCE_RECEIPT_V1";source:"Hyperliquid/metaAndAssetCtxs";
 requestedAt:number;receivedAt:number;selectedCount:number;decodedTextSha256:string;
 normalizedBaseSha256:string;receiptSha256:string;rightsStatus:"UNREVIEWED";providerAttested:false;
};
export type EyeMarketReport={
 sourceReceipt?:EyeMarketSourceReceipt;
 source:"Hyperliquid";observedAt:number;status:"READY"|"PARTIAL"|"UNAVAILABLE";
 /** Optional: distinguish a current upstream tape from time-limited last-good recovery. */
 upstreamStatus?:"CURRENT"|"LAST_GOOD_UPSTREAM_UNAVAILABLE";
 markets:EyeMarketSnapshot[];
 disclosure:"mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive";
};
export type EyeMarketLoadState = "loading" | "ready" | "error";
export function eyeMarketObservationState(report: EyeMarketReport, state: EyeMarketLoadState, now: number) {
 if(state==="error")return "offline";
 if(state==="loading")return "loading";
 if(report.upstreamStatus==="LAST_GOOD_UPSTREAM_UNAVAILABLE")return "cached";
 const age=report.observedAt>0?now-report.observedAt:Infinity;
 if(age < -60_000 || age > 180_000)return "stale";
 return report.status==="PARTIAL"?"partial":"recent";
}

export function eyeMarketObservationLabel(status: ReturnType<typeof eyeMarketObservationState>, ru: boolean) {
 switch(status){
  case "loading": return ru?"Загрузка":"Loading";
  case "offline": return ru?"Источник недоступен":"Source unavailable";
  case "cached": return ru?"Сохранённый снимок · источник недоступен":"Cached observation · source unavailable";
  case "stale": return ru?"Данные устарели":"Stale observation";
  case "partial": return ru?"Частичные данные":"Partial data";
  case "recent": return ru?"Недавний снимок":"Recent snapshot";
 }
}
const rawObj=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
const toNumber=(v:unknown):number=>typeof v==="string"||typeof v==="number"?Number(v):NaN;
export function eyeMarketNameSafe(symbol:string):boolean{
 return /^[A-Za-z0-9_-]{1,22}$/.test(symbol)&&!symbol.startsWith("-");
}
/** Strictly validate the UI's own read-only market API boundary.
 * It is never permission to trade and does not claim an exchange signature.
 * A malformed HTTP-200 or an outage cannot be promoted to a fresh quote.
 */
export function parseVerifiedEyeMarketReport(input:unknown,now=Date.now()):EyeMarketReport|null{
 if(!input||typeof input!=="object"||Array.isArray(input))return null;
 const v=input as Record<string,unknown>;
 if(v["source"]!=="Hyperliquid"||
    v["disclosure"]!=="mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive"||
    (v["status"]!=="READY"&&v["status"]!=="PARTIAL"&&v["status"]!=="UNAVAILABLE")||
    !Array.isArray(v["markets"])||v["markets"].length>EYE_UNIVERSE_LIMIT)return null;
 const mode=v["upstreamStatus"];
 if(mode!==undefined&&mode!=="CURRENT"&&mode!=="LAST_GOOD_UPSTREAM_UNAVAILABLE")
   return null;
 const stamp=v["observedAt"];
 if(typeof stamp!=="number"||!Number.isSafeInteger(stamp)||stamp<0||
    stamp>now+60_000)return null;
 if(v["status"]==="UNAVAILABLE")
   return stamp===0&&v["markets"].length===0&&mode===undefined
     ?input as EyeMarketReport:null;
 if(stamp===0||v["markets"].length===0||
    (mode==="LAST_GOOD_UPSTREAM_UNAVAILABLE"&&v["status"]!=="PARTIAL"))return null;
 const receipt=v["sourceReceipt"];
 if(receipt!==undefined){
   const r=rawObj(receipt),sha=(x:unknown)=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
   const requested=r["requestedAt"];
   if(r["schema"]!=="EYE_BASE_SOURCE_RECEIPT_V1"||r["source"]!=="Hyperliquid/metaAndAssetCtxs"||
     typeof requested!=="number"||!Number.isSafeInteger(requested)||requested<=0||requested>stamp||stamp-requested>6500||
     r["receivedAt"]!==stamp||r["selectedCount"]!==v["markets"].length||
     !sha(r["decodedTextSha256"])||!sha(r["normalizedBaseSha256"])||!sha(r["receiptSha256"])||
     r["rightsStatus"]!=="UNREVIEWED"||r["providerAttested"]!==false)return null;
 }
 const seen=new Set<string>();
 const validNumber=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n);
 for(const item of v["markets"]){
   if(!item||typeof item!=="object"||Array.isArray(item))return null;
   const m=item as Record<string,unknown>;
   const symbol=m["symbol"];
   if(typeof symbol!=="string"||!eyeMarketNameSafe(symbol)||seen.has(symbol))
     return null;
   seen.add(symbol);
   if(!validNumber(m["markPx"])||m["markPx"]<=0||
      !validNumber(m["volume24hUsd"])||m["volume24hUsd"]<0||
      !validNumber(m["openInterestUsd"])||m["openInterestUsd"]<0||
      !validNumber(m["fundingRate"])||!validNumber(m["change24hPct"])||
      m["priceObservedAt"]!==stamp)return null;
   const vol=m["realizedVol24hPct"],volAt=m["volObservedAt"];
   if(vol===null){
     if(volAt!==null)return null;
   }else if(!validNumber(vol)||vol<0||vol>=1000||
            typeof volAt!=="number"||!Number.isSafeInteger(volAt)||
            volAt<=0||volAt>now+60_000)return null;
   if(m["volatilityReceipt"]!==undefined){
     const r=rawObj(m["volatilityReceipt"]),requested=r["requestedAt"],first=r["firstCloseAt"],last=r["lastCloseAt"];
     const sha=(x:unknown)=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
     if(vol===null||typeof volAt!=="number"||r["schema"]!=="EYE_VOLATILITY_RECEIPT_V1"||r["source"]!=="Hyperliquid/candleSnapshot"||r["symbol"]!==symbol||r["value"]!==vol||r["receivedAt"]!==volAt||r["returnCount"]!==24||
       typeof requested!=="number"||!Number.isSafeInteger(requested)||requested<=0||requested>volAt||volAt-requested>6500||
       typeof first!=="number"||!Number.isSafeInteger(first)||first<=0||typeof last!=="number"||!Number.isSafeInteger(last)||last>=requested||requested-last>7200000||last-first!==24*3600000||(last+1)%3600000!==0||
       !sha(r["decodedTextSha256"])||!sha(r["windowSha256"])||!sha(r["receiptSha256"])||r["rightsStatus"]!=="UNREVIEWED"||r["providerAttested"]!==false)return null;
   }
 }
 return input as EyeMarketReport;
}

/** Use only observed Hyperliquid metadata/contexts; never assume a listing exists. */
export function selectEyeMarketUniverse(universe:unknown,contexts:unknown,at:number):EyeMarketSnapshot[]{
 if(!Array.isArray(universe)||!Array.isArray(contexts))return [];
 const found:EyeMarketSnapshot[]=[];
 const visited=new Set<string>();
 for(let i=0;i<Math.min(universe.length,contexts.length);i++){
   const meta=rawObj(universe[i]),ctx=rawObj(contexts[i]),name=meta["name"];
   if(typeof name!=="string"||!eyeMarketNameSafe(name)||visited.has(name))continue;
   const px=toNumber(ctx["markPx"]),prev=toNumber(ctx["prevDayPx"]),vol=toNumber(ctx["dayNtlVlm"]),
     oi=toNumber(ctx["openInterest"]),funding=toNumber(ctx["funding"]);
   if(![px,prev,vol,oi,funding].every(Number.isFinite)||px<=0||prev<=0||vol<0||oi<0)continue;
   visited.add(name);
   found.push({symbol:name,markPx:px,change24hPct:(px-prev)/prev*100,volume24hUsd:vol,
      openInterestUsd:oi*px,fundingRate:funding,realizedVol24hPct:null,
      priceObservedAt:at,volObservedAt:null});
 }
 // Featured coins remain easy to access without claiming they are the highest-volume markets.
 const leaders=found.sort((a,b)=>b.volume24hUsd-a.volume24hUsd);
 const preferred=EYE_MARKETS.map(name=>leaders.find(x=>x.symbol===name))
   .filter((x):x is EyeMarketSnapshot=>x!==undefined);
 const seen=new Set(preferred.map(x=>x.symbol));
 return [...preferred,...leaders.filter(x=>!seen.has(x.symbol))].slice(0,EYE_UNIVERSE_LIMIT);
}
export function realizedHourlyVol24h(candles:readonly {t:number;T:number;c:number}[],now:number):number|null{
 // Require exactly 25 closed, consecutive hourly candle closes: 24 hourly log returns.
 const oneHour=3_600_000;
 const verified=candles.filter(c=>Number.isFinite(c.t)&&Number.isFinite(c.T)&&Number.isFinite(c.c)&&c.c>0&&
   c.T<=now&&c.T-c.t>=oneHour-1&&c.T-c.t<=oneHour+1)
   .sort((a,b)=>a.t-b.t);
 const unique=new Map<number,{t:number;T:number;c:number}>(verified.map(c=>[c.t,c]));
 const last=[...unique.values()].slice(-25);
 if(last.length!==25)return null;
 if(last.at(-1)!.T<now-2*oneHour)return null; // not current
 for(let i=1;i<last.length;i++)if(last[i]!.t-last[i-1]!.t!==oneHour)return null;
 const ret=last.slice(1).map((c,i)=>Math.log(c.c/last[i]!.c));
 // Realized volatility over 24 one-hour steps (square root of squared log returns).
 const rv=100*Math.sqrt(ret.reduce((sum,v)=>sum+v*v,0));
 return Number.isFinite(rv)&&rv>=0&&rv<1000?rv:null;
}
export const eyePrice=(n:number,ru:boolean)=>{
 if(!(n>0)||!Number.isFinite(n))return "—";
 if(n<0.00000001)return n.toExponential(2);
 const digits=n>=1000?0:n>=10?2:n>=1?3:n>=0.01?4:n>=0.0001?6:8;
 return new Intl.NumberFormat(ru?"ru-RU":"en-US",{maximumFractionDigits:digits}).format(n);
};
export const eyeUsdCompact=(n:number,ru:boolean)=>Number.isFinite(n)&&n>=0?
 new Intl.NumberFormat(ru?"ru-RU":"en-US",{notation:"compact",maximumFractionDigits:1}).format(n)+" $":"—";
