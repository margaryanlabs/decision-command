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
 // A simple tick % pageCount resonates with a 60s cron (four 15s ticks)
 // and may still starve pages when pageCount divides four. A low-discrepancy
 // irrational phase distributes periodic 15s/60s/300s runs across pages.
 // This is a bounded starvation mitigation, NOT a durability guarantee:
 // strict fairness at scale needs an explicit database-backed cursor.
 const pageCount=Math.ceil(total/batchSize);
 const tick=Math.floor(nowMs/windowMs);
 const phase=((tick%1_000_003)*0.6180339887498949)%1;
 const pageIndex=Math.min(pageCount-1,Math.floor(phase*pageCount));
 const from=pageIndex*batchSize;
 return {from,to:Math.min(total-1,from+batchSize-1)};
}
