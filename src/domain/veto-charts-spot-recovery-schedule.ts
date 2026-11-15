/**
 * VETO Charts V202: bounded deterministic rotation over pending TESTNET orders.
 *
 * The former "oldest 3" sweep can starve newer UNKNOWN orders forever because
 * a passive UNKNOWN observation deliberately does not mutate updated_at.
 * This page is a pure selection policy, never an exchange order instruction.
 */
export type SpotRecoveryPage={from:number;to:number};
export function spotRecoveryPage(
 total:number,nowMs:number,batchSize=3,windowMs=15_000,
):SpotRecoveryPage|null{
 if(!Number.isSafeInteger(total)||total<=0||
    !Number.isSafeInteger(nowMs)||nowMs<0||
    !Number.isSafeInteger(batchSize)||batchSize<1||
    !Number.isSafeInteger(windowMs)||windowMs<1)return null;
 // At most batchSize rows per worker call. Across successive windows, every
 // position within the frozen count is visited, without an offset cursor store.
 const pageCount=Math.ceil(total/batchSize);
 const pageIndex=Math.floor(nowMs/windowMs)%pageCount;
 const from=pageIndex*batchSize;
 return {from,to:Math.min(total-1,from+batchSize-1)};
}
