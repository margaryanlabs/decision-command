import "@tanstack/react-start/server-only";
import {admitBinancePerpetualOrder,type PerpetualOrder} from "../domain/veto-charts-perpetual-execution.ts";
import {
 fetchBinancePerpetualRisk,lookupPerpetualOrder,sendPerpetualIoc,
} from "./veto-charts-perpetual-orders.server.ts";
import {fetchPerpetualMarket,type CentralizedPerpetualAccount} from "./veto-charts-perpetual-markets.server.ts";
import type {PerpetualBase} from "../domain/veto-charts-perpetual-risk";

export type PerpetualJob={
 id:string;leaseToken:string;ownerId:string;accountId:string;fingerprint:string;
 venue:CentralizedPerpetualAccount["venue"];base:PerpetualBase;
 state:"CLAIMED"|"DISPATCHING"|"UNKNOWN"|"ACKNOWLEDGED"|"OPEN"|"PARTIAL";
 exchangeOrderId:string|null;intent:PerpetualOrder;
};
export type PerpetualQueue={
 take():Promise<PerpetualJob|null>;
 update(job:PerpetualJob,step:"dispatch"|"prepare"|"defer"|"observe"|"unsent",payload:object):Promise<boolean>;
};
type WorkerDependencies={
 queue:PerpetualQueue;
 account(job:PerpetualJob):Promise<CentralizedPerpetualAccount|null>;
 enabled:boolean;
 fetcher?:typeof fetch;
};

/** Each tick leases one job. Post-dispatch jobs can only be looked up. */
export async function runPerpetualWorkerTick({queue,account,enabled,fetcher=fetch}:WorkerDependencies){
 const job=await queue.take();
 if(!job)return "IDLE";
 const update=async(step:Parameters<PerpetualQueue["update"]>[1],payload:object,result:string)=>
  await queue.update(job,step,payload)?result:"LEASE_LOST";

 if(job.state!=="CLAIMED"){
  let observed;
  try{
   const credentials=await account(job);
   if(!credentials||credentials.venue!==job.venue)throw Error("ACCOUNT_UNAVAILABLE");
   observed=await lookupPerpetualOrder(credentials,job.intent,job.exchangeOrderId,fetcher);
  }catch{return update("defer",{},"RECONCILIATION_PENDING");}
  return update("observe",observed,observed.state);
 }

 const deny=(reason:string)=>update("prepare",{state:"BLOCKED",reason},"BLOCKED");
 if(job.venue!=="binance")return deny("ACCOUNT_RISK_ADAPTER_UNAVAILABLE");
 if(job.intent.expiresAt<=Date.now())return deny("SIGNAL_EXPIRED");
 let credentials;
 let admission;
 try{
  credentials=await account(job);
  if(!credentials||credentials.venue!==job.venue)return deny("ACCOUNT_UNAVAILABLE");
  const market=await fetchPerpetualMarket(job.venue,job.base,fetcher);
  const risk=await fetchBinancePerpetualRisk(credentials,market,fetcher);
  admission=admitBinancePerpetualOrder(job.intent,market,risk,Date.now());
 }catch{return deny("PREFLIGHT_UNAVAILABLE");}
 if(!admission.ok)return deny(admission.code);
 if(!enabled)return update("prepare",{state:"CHECKED",reason:"SHADOW_PREFLIGHT_PASSED"},"CHECKED");
 if(!await queue.update(job,"dispatch",{validUntil:admission.validUntil}))return deny("DISPATCH_NOT_AUTHORIZED");
 // Only the original lease holder reaches this branch before doing a POST.
 // A crash or timeout remains ambiguous and follows the lookup-only path.
 if(Date.now()>=admission.validUntil)return update("unsent",{},"PREFLIGHT_EXPIRED_UNSENT");
 let ack;
 try{ack=await sendPerpetualIoc(credentials,job.intent,fetcher);}
 catch{return update("defer",{},"RECONCILIATION_PENDING");}
 return update("observe",ack,ack.state);
}
