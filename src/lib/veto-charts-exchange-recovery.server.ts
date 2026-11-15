/**
 * Owner-scoped passive exchange recovery sweep.
 *
 * This worker NEVER creates, amends, cancels or resubmits orders. It only
 * queries exchange truth for previously reserved immutable clientOrderIds.
 * Triggered by a separate authenticated server-only endpoint; no browser token
 * can authorize it. This is a bounded TESTNET foundation, not a 24/7 daemon.
 */
import "@tanstack/react-start/server-only";
import {chartsServiceClient} from "./veto-charts-billing.server";
import {reconcileChartsSpotIntent,chartsExchangeBackendReady} from "./veto-charts-live-execution.server";
import {spotRecoveryPage} from "../domain/veto-charts-spot-recovery-schedule";

const RECOVERY_STATES=[
 "RESERVED","DISPATCHING","ACKNOWLEDGED",
 "UNKNOWN","OPEN","PARTIALLY_FILLED",
] as const;
export type SpotRecoveryResult={
 ok:true;examined:number;resolved:number;stillUnknown:number;failed:number;
}|{ok:false;code:"RECOVERY_UNAVAILABLE"|"RECOVERY_QUERY_FAILED"};

export async function recoverPendingTestnetSpotOrders():Promise<SpotRecoveryResult>{
 // Vault and Charts-only service key must exist even if exchange submission
 // flags are OFF: reconciliation must remain possible while paused.
 if(!chartsExchangeBackendReady())
  return {ok:false,code:"RECOVERY_UNAVAILABLE"};
 // Passive sweep is deliberately TESTNET-only. Never touch LIVE without a
 // separate certified server-to-server authorization boundary.
 const now=Date.now(),cutoff=new Date(now-15_000).toISOString();
 // Count all eligible TESTNET orders first. A fixed oldest-3 LIMIT can
 // starve the rest forever when the oldest three remain UNKNOWN.
 const {count,error:countError}=await chartsServiceClient()
  .from("vc_live_order_intents")
  .select("client_order_id",{count:"exact",head:true})
  .eq("mode","testnet")
  .in("state",[...RECOVERY_STATES])
  .lt("created_at",cutoff);
 if(countError||typeof count!=="number"||!Number.isSafeInteger(count)||count<0)
  return {ok:false,code:"RECOVERY_QUERY_FAILED"};
 const page=spotRecoveryPage(count,now);
 if(!page)return {ok:true,examined:0,resolved:0,stillUnknown:0,failed:0};
 const {data,error}=await chartsServiceClient()
  .from("vc_live_order_intents")
  .select("owner_id,client_order_id")
  .eq("mode","testnet")
  .in("state",[...RECOVERY_STATES])
  .lt("created_at",cutoff)
  .order("created_at",{ascending:true})
  .order("client_order_id",{ascending:true})
  .range(page.from,page.to);
 if(error)return {ok:false,code:"RECOVERY_QUERY_FAILED"};
 const orders=data??[];
 // Concurrent lookup makes maximum runtime bounded by the slowest provider
 // rather than serial timeouts. Never run unlimited provider calls.
 const results=await Promise.allSettled(orders.map(order=>
  reconcileChartsSpotIntent(String(order.owner_id),String(order.client_order_id))
 ));
 let resolved=0,stillUnknown=0,failed=0;
 for(const result of results){
  if(result.status==="rejected"||!result.value.ok){failed++;continue;}
  if(result.value.status.state==="UNKNOWN")stillUnknown++;
  else resolved++;
 }
 return {ok:true,examined:orders.length,resolved,stillUnknown,failed};
}
