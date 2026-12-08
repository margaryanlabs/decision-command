/** Public navigation only. A base asset is not a venue, contract, price, receipt or authorization. */
export type ContinuityAsset="BTC"|"ETH"|"SOL";
export function continuityAsset(value:unknown):ContinuityAsset|null{
 return value==="BTC"||value==="ETH"||value==="SOL"?value:null;
}
/** Explicit mapping only for the existing AI pilot labels, not arbitrary market identifiers. */
export function continuityAiAsset(value:unknown):ContinuityAsset|null{
 return value==="BTCUSDT"?"BTC":value==="ETHUSDT"?"ETH":value==="SOLUSDT"?"SOL":null;
}
export function continuityHref(target:"charts"|"ai"|"atlas",asset:unknown,ru:boolean):string|null{
 const symbol=continuityAsset(asset);
 if(!symbol)return null;
 const path=target==="charts"?"/veto-charts":target==="ai"?"/veto-ai":"/eye-lite";
 return path+"?"+(target==="charts"?"market":"symbol")+"="+symbol+(ru?"&lang=ru":"");
}
/** Strict archive link: exact server receipt source and inclusive candle close.
 * Caller must have already authenticated the receipt owner. Not a receipt share or reproduction guarantee.
 */
const durations={"5m":300000,"15m":900000,"1h":3600000,"4h":14400000,"1d":86400000} as const;
export function receiptReplayHref(row:{symbol:unknown;timeframe:unknown;source?:unknown;observed_close_at?:unknown},ru:boolean,now:number):string|null{
 const symbol=continuityAsset(row.symbol),interval=row.timeframe;
 if(!symbol||typeof interval!=="string"||!Object.hasOwn(durations,interval)||row.source!=="Hyperliquid/candleSnapshot"||
 typeof row.observed_close_at!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}(?:Z|\+00:00)$/.test(row.observed_close_at)||!Number.isSafeInteger(now))return null;
 const close=Date.parse(row.observed_close_at);
 if(!Number.isSafeInteger(close)||close<=0||close>=now||new Date(close).toISOString()!==row.observed_close_at.replace("+00:00","Z")||
 (close+1)%durations[interval as keyof typeof durations]!==0)return null;
 return "/veto-charts?market="+symbol+"&interval="+interval+"&at="+close+(ru?"&lang=ru":"");
}
export function currentContinuityAllowed(replay:unknown,pendingClose:unknown,identityReady:boolean):boolean{
 return identityReady&&!replay&&pendingClose===null;
}
