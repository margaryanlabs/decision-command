/** Public read-only Hyperliquid context for VETO Eye. Observations, not signals. */
export type EyeMarketSymbol=string;
/** Real perpetuals available in Hyperliquid; this is not spot or TradFi coverage. */
export const EYE_MARKETS= ["BTC","ETH","SOL","HYPE","XRP","DOGE","BNB","SUI"] as const;
export const EYE_UNIVERSE_LIMIT=60;
export type EyeMarketSnapshot={
 symbol:EyeMarketSymbol;markPx:number;change24hPct:number;volume24hUsd:number;
 openInterestUsd:number;fundingRate:number;realizedVol24hPct:number|null;
 priceObservedAt:number;volObservedAt:number|null;
};
export type EyeMarketReport={
 source:"Hyperliquid";observedAt:number;status:"READY"|"PARTIAL"|"UNAVAILABLE";
 /** Optional: distinguish a current upstream tape from time-limited last-good recovery. */
 upstreamStatus?:"CURRENT"|"LAST_GOOD_UPSTREAM_UNAVAILABLE";
 markets:EyeMarketSnapshot[];
 disclosure:"mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive";
};
const rawObj=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
const toNumber=(v:unknown):number=>typeof v==="string"||typeof v==="number"?Number(v):NaN;
export function eyeMarketNameSafe(symbol:string):boolean{
 return /^[A-Za-z0-9_-]{1,22}$/.test(symbol)&&!symbol.startsWith("-");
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
