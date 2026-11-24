/** Retry-After from our read-only catalogue endpoint; no automatic retries. */
export function catalogueRetryUntil(status:number,header:string|null,now:number):number|null {
  if(status!==429||!Number.isSafeInteger(now)||now<=0||header===null||!/^\d{1,6}$/.test(header))return null;
  const seconds=Number(header);
  const until=now+seconds*1000;
  return seconds>0&&Number.isSafeInteger(until)?until:null;
}
