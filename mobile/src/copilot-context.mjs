import {pointReference} from "./point-ask.mjs";
// A chart observation is a UI context, never authorization, execution, or AI evidence.
export const emptyChartContext=()=>null;
const validId=v=>typeof v==="string"&&v.length>0&&v.length<=80&&/^(?:[A-Za-z0-9][A-Za-z0-9_.:-]*|@[0-9]+|PURR\/USDC)$/.test(v)&&!v.includes("..")&&!v.includes("::");
const intervals=new Set(["1m","3m","5m","15m","30m","1h","2h","4h","6h","8h","12h","1d","3d","1w","1M"]);
export function chartContext(input){
 if(!input||typeof input!=="object"||!validId(input.coin)||!validId(input.base)||!validId(input.quote)||input.venue!=="Hyperliquid"||!["spot","perp"].includes(input.kind)||!intervals.has(input.interval))return null;
 const state=["READY","STALE","INSUFFICIENT","REPLAY","EXTENDED"].includes(input.state)?input.state:"INSUFFICIENT";
 const close=Number.isSafeInteger(input.close)&&input.close>0&&input.close<=Date.now()?input.close:null;
 const selected=typeof input.selected==="string"&&input.selected.length<=200?input.selected:null;
 const context={coin:input.coin,base:input.base,quote:input.quote,venue:input.venue,kind:input.kind,interval:input.interval,state,close,selected};
 if(Object.hasOwn(input,"fetchedAt"))context.fetchedAt=Number.isSafeInteger(input.fetchedAt)&&input.fetchedAt>=1e12&&input.fetchedAt<=Date.now()?input.fetchedAt:null;
 const p=pointReference({...context,point:input.point});
 return p?{...context,point:{id:p.id,kind:p.kind,state:p.state,price:p.price,confirmedAt:p.confirmedAt,asOf:p.cutoff,source:"Hyperliquid/candleSnapshot",symbol:p.instrument,interval:p.timeframe}}:context;
}
export function sameChartContext(a,b){return JSON.stringify(a)===JSON.stringify(b)}
export function copilotTarget(c){
 // This gateway's supported asset is Binance.US spot, NOT the Hyperliquid contract.
 // Never silently convert a tokenized equity, spot pair or DEX namespace.
 if(!c||c.venue!=="Hyperliquid"||c.kind!=="perp"||c.quote!=="USD"||!["BTC","ETH","SOL"].includes(c.coin)||c.base!==c.coin)return null;
 return {symbol:c.coin+"USDT",source:"Hyperliquid",target:"Binance.US",interval:"1h"};
}
export function copilotQuestion(c,ru){
 const target=copilotTarget(c);if(!target)return null;
 // Deliberately request comparison research rather than claim identical sources.
 return ru?`Исследуй ${target.symbol} на Binance.US Spot (1h). Сравни с контекстом наблюдения ${c.coin} Hyperliquid Perp (${c.interval}); не считай эти рынки или интервалы эквивалентными.`:`Research ${target.symbol} on Binance.US Spot (1h). Compare with the observation context of ${c.coin} Hyperliquid Perp (${c.interval}); do not treat the venues or timeframes as equivalent.`;
}
