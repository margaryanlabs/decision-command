/** A previous public metadata snapshot is not a quote or execution permission. */
export const BINANCE_METADATA_MAX_STALE_MS=24*60*60*1000;
export function canReuseBinanceCatalogue(venue:string,observedAt:number,now:number,retryAfterSeconds:number):boolean {
  return venue==="binance"&&Number.isSafeInteger(observedAt)&&observedAt>0&&Number.isSafeInteger(now)&&now>=observedAt&&now-observedAt<=BINANCE_METADATA_MAX_STALE_MS&&Number.isSafeInteger(retryAfterSeconds)&&retryAfterSeconds>0&&retryAfterSeconds<=999999;
}
