/**
 * Owner-scoped passive exchange recovery sweep.
 *
 * This worker NEVER creates, amends, cancels or resubmits orders. It only
 * queries exchange truth for previously reserved immutable clientOrderIds.
 * Triggered by a separate authenticated server-only endpoint; no browser token
 * can authorize it. This is a bounded TESTNET foundation, not a 24/7 daemon.
 */
import "@tanstack/react-start/server-only";
import {chartsServiceClient,chartsServiceReady} from "./veto-charts-billing.server";
import {vetoChartsOwnerStorageConfig} from "./veto-charts-auth.server";
import {reconcileChartsSpotIntent} from "./veto-charts-live-execution.server";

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
 if(!chartsServiceReady()||!vetoChartsOwnerStorageConfig()||
    !process.env["VETO_CHARTS_EXCHANGE_VAULT_KEY_B64"])
  return {ok:false,code:"RECOVERY_UNAVAILABLE"};
 // Passive sweep is deliberately TESTNET-only. Never touch LIVE without a
 // separate certified server-to-server authorization boundary.
 const {data,error}=await chartsServiceClient()
  .from("vc_live_order_intents")
  .select("owner_id,client_order_id")
  .eq("mode","testnet")
  .in("state",[...RECOVERY_STATES])
  .lt("created_at",new Date(Date.now()-15_000).toISOString())
  .order("updated_at",{ascending:true})
  .limit(3);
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
