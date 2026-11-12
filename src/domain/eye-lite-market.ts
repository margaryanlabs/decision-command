/** Public read-only Hyperliquid context for VETO Eye. Observations, not signals. */
export type EyeMarketSymbol="BTC"|"ETH"|"SOL";
export const EYE_MARKETS:readonly EyeMarketSymbol[]=["BTC","ETH","SOL"];
export type EyeMarketSnapshot={
 symbol:EyeMarketSymbol;markPx:number;change24hPct:number;volume24hUsd:number;
 openInterestUsd:number;fundingRate:number;realizedVol24hPct:number|null;
 priceObservedAt:number;volObservedAt:number|null;
};
export type EyeMarketReport={
 source:"Hyperliquid";observedAt:number;status:"READY"|"PARTIAL"|"UNAVAILABLE";
 markets:EyeMarketSnapshot[];disclosure:"mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive";
};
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
export const eyePrice=(n:number,ru:boolean)=>n>0&&Number.isFinite(n)?
 new Intl.NumberFormat(ru?"ru-RU":"en-US",{maximumFractionDigits:n>=10?0:2}).format(n):"—";
export const eyeUsdCompact=(n:number,ru:boolean)=>Number.isFinite(n)&&n>=0?
 new Intl.NumberFormat(ru?"ru-RU":"en-US",{notation:"compact",maximumFractionDigits:1}).format(n)+" $":"—";
