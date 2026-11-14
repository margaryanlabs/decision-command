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
import {loadV176DueOwnerAnchors,appendV176ServerMarks,
 v176MemoryWriteEnabled} from "./veto-charts-v176-memory.server.ts";

export type V176SweepResult={
 kind:"VETO_CHARTS_MEMORY_SWEEP_V176";
 state:"DISABLED"|"BUSY"|"UNAVAILABLE"|"OK";
 due:number;
 fetched:number;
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
  for(const item of due){
   const coin=item.signed_anchor.instrumentId.endsWith(":BTC")?"BTC":"ETH";
   try{
    // A server-origin provider query, not client-supplied or historical
    // interpolation. Checked to 200 bars (~33d), anchor TTL <=14d.
    const rows=await fetchCandles(coin,"4h",200,
      AbortSignal.timeout(12_000));
    const observedAt=Date.now();
    const result=evaluateV175ServerPricePath(
      item.signed_anchor,rows,observedAt,"SCHEDULED_SERVER_SWEEP");
    fetched++;
    if(result.status==="WITHHELD"){
      withheld++;
      continue;
    }
    const ack=await appendV176ServerMarks(
      item.owner_user_id,item.signed_anchor,result);
    if(ack.status==="RECORDED")recorded+=ack.newMarks;
    else if(ack.status==="ALREADY_RECORDED"){
      // Another independent replica may have raced this batch; success
      // means the signed source mark was already in append-only storage.
    }else failed++;
   }catch{failed++;}
  }
  return report("OK",{due:due.length,fetched,recorded,withheld,failed});
 }catch{return report("UNAVAILABLE");}
 finally{running=false;}
}
