/** Preserve the original retrieval clock, not the time a cached record was read. */
export function councilSourceClock(retrievedAt:number,now:number,maxAgeMs:number):string|null {
  if(!Number.isSafeInteger(retrievedAt)||retrievedAt<=0||!Number.isSafeInteger(now)||now<retrievedAt||!Number.isSafeInteger(maxAgeMs)||maxAgeMs<0||now-retrievedAt>maxAgeMs)return null;
  if(retrievedAt>8.64e15)return null;
  return new Date(retrievedAt).toISOString();
}
