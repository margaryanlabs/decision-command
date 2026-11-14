/**
 * VETO Charts V176 — bounded, server-only scheduled forward observation.
 *
 * A scheduled QA SSR request can scan the owner-scoped due queue after
 * explicit DB schema approval. It never submits orders, looks up clients'
 * local research, backfills missing source candles, or rewrites outcomes.
 *
 * No scheduler is created or enabled by this code. Production OFF.
 */
import "@tanstack/react-start/server-only";
import {fetchCandles} from "../data/market/market-intelligence.ts";
import {evaluateV175ServerPricePath} from
 "../domain/veto-charts-v175-server-price-path.ts";
import {createV176SourceBatch,type V176NativeCoin} from
 "../domain/veto-charts-v176-batch-source.ts";
import {loadV176DueOwnerAnchors,appendV176ServerMarks,
 appendV176SweepAttempt,v176MemoryWriteEnabled,
 type V176AttemptStatus,
} from "./veto-charts-v176-memory.server.ts";

export type V176SweepResult={
 kind:"VETO_CHARTS_MEMORY_SWEEP_V176";
 state:"DISABLED"|"BUSY"|"UNAVAILABLE"|"OK";
 due:number;
 fetched:number;
 providerRequests:number;
 recorded:number;
 withheld:number;
 failed:number;
 tradeOrdersCreated:0;
 paperRunsModified:0;
};
let running=false;
let lastAttemptAt=0;
const safeNumber=(x:number)=>Number.isSafeInteger(x)&&x>=0?x:0;
const report=(state:V176SweepResult["state"],metrics?:Partial<V176SweepResult>):
 V176SweepResult=>({
 kind:"VETO_CHARTS_MEMORY_SWEEP_V176",state,
 due:safeNumber(metrics?.due??0),fetched:safeNumber(metrics?.fetched??0),
 providerRequests:safeNumber(metrics?.providerRequests??0),
 recorded:safeNumber(metrics?.recorded??0),
 withheld:safeNumber(metrics?.withheld??0),
 failed:safeNumber(metrics?.failed??0),
 tradeOrdersCreated:0,paperRunsModified:0,
});

/** Invocation requires independent secret in api.charts-memory-sweep.ts.
 * Code remains dormant unless both database and cron gates are true.
 * A distributed rollout needs central queue leasing and quotas, not this
 * in-process demo gate alone. */
export async function sweepV176ProspectiveOutcomes():Promise<V176SweepResult>{
 if(process.env["VETO_CHARTS_V176_CRON_ENABLED"]!=="true"||
    process.env["VETO_CHARTS_V175_FOLLOWUP_ENABLED"]!=="true"||
    !v176MemoryWriteEnabled())return report("DISABLED");
 const now=Date.now();
 if(running||now-lastAttemptAt<10*60_000)return report("BUSY");
 running=true;lastAttemptAt=now;
 try{
  const due=await loadV176DueOwnerAnchors(6);
  if(!due)return report("UNAVAILABLE");
  let fetched=0,recorded=0,withheld=0,failed=0;
  // One independently fetched timestamped snapshot per native market
  // per batch, not one network request per owner/decision. Both successes
  // and failures are shared; no process-wide stale price cache.
  const sharedSource=createV176SourceBatch(async(coin:V176NativeCoin)=>{
    const rows=await fetchCandles(coin,"4h",200,
      AbortSignal.timeout(12_000));
    return {rows,capturedAtMs:Date.now()};
  });
  for(const item of due){
   // A previous owner may have consumed most of this 3-minute sweep
   // window. Do not produce data using a claim that already expired.
   if(Date.now()>=item.lease_expires_at_ms){failed++;continue;}
   const coin:V176NativeCoin=item.signed_anchor.instrumentId.endsWith(":BTC")
     ?"BTC":"ETH";
   let attemptedStatus:V176AttemptStatus="SOURCE_UNAVAILABLE";
   let attemptedReason="SOURCE_FETCH_FAILED";
   let itemFailed=false;
   try{
    // A server-origin provider query, not client-supplied historical backfill.
    // No interpolated 4h bars, up to 200 rows (~33d), anchor TTL <=14d.
    const snapshot=await sharedSource.get(coin);
    const result=evaluateV175ServerPricePath(
      item.signed_anchor,snapshot.rows,snapshot.capturedAtMs,
      "SCHEDULED_SERVER_SWEEP");
    fetched++;
    if(result.status==="WITHHELD"){
      withheld++;
      attemptedStatus="SOURCE_WITHHELD";
      attemptedReason=result.reason;
    }else{
      const ack=await appendV176ServerMarks(
        item.owner_user_id,item.signed_anchor,result,item.lease_token);
      if(ack.status==="RECORDED"){
        recorded+=ack.newMarks;
        attemptedStatus="SAVED";
        attemptedReason="MARKS_COMMITTED";
      }else if(ack.status==="ALREADY_RECORDED"){
        attemptedStatus="NO_NEW_MARKS";
        attemptedReason="ALREADY_RECORDED";
      }else{
        attemptedStatus="STORAGE_UNAVAILABLE";
        attemptedReason="MARK_STORAGE_FAILED";
        itemFailed=true;
      }
    }
   }catch{
    attemptedStatus="SOURCE_UNAVAILABLE";
    attemptedReason="SOURCE_FETCH_FAILED";
    itemFailed=true;
   }finally{
    // Every processed decision gets a bounded cooldown record. This avoids
    // the oldest unavailable source starving other owners for the next hour.
    const logged=await appendV176SweepAttempt(
      item.owner_user_id,item.signed_anchor,
      attemptedStatus,attemptedReason,item.lease_token);
    if(!logged)itemFailed=true;
   }
   if(itemFailed)failed++;
  }
  return report("OK",{due:due.length,fetched,
    providerRequests:sharedSource.requests(),recorded,withheld,failed});
 }catch{return report("UNAVAILABLE");}
 finally{running=false;}
}
