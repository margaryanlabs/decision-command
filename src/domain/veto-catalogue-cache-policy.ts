/** Metadata cache lifetime; never a quote lifetime or execution authorization. */
export function catalogueTtlMs(venue:string):number {
  return venue==="binance"?300_000:60_000;
}
export function catalogueSnapshotFresh(venue:string,observedAt:number,now:number):boolean {
  return Number.isSafeInteger(observedAt)&&Number.isSafeInteger(now)&&observedAt>0&&now>=observedAt&&now-observedAt<catalogueTtlMs(venue);
}
