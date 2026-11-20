/**
 * Charts-only SSR gate for paid research endpoints.
 * Verified owner identity comes from verifyVetoChartsUser() at route.
 * A browser-supplied plan, payment response, or JWT plan claim is ignored.
 *
 * Consumer Charts billing DB read does not require merchant payments ON.
 * Both the billing membership and legacy grant are read by trusted service
 * client with exact owner equality; DB/config errors FAIL CLOSED.
 */
import "@tanstack/react-start/server-only";
import {preferChartsStarsAccess,readChartsStarsAccess} from "./veto-charts-stars-access.server.ts";
import {chartsServiceClient,chartsServiceReady} from
 "./veto-charts-billing.server";
import {
 CHARTS_CAPABILITY_MIN_PLAN,decideChartsCapability,resolveChartsOwnerTier,
 type ChartsServerCapability,type VetoChartsTier,
} from "../domain/veto-charts-tier-access";

export type ChartsPaidAccess={
 status:"GRANTED"|"PLAN_REQUIRED"|"PLAN_UNAVAILABLE"|"UNAVAILABLE";
 requiredPlan:VetoChartsTier;
};

export async function checkChartsPaidCapability(
 ownerId:string,capability:ChartsServerCapability,
):Promise<ChartsPaidAccess>{
 const requiredPlan=CHARTS_CAPABILITY_MIN_PLAN[capability];
 if(!requiredPlan||requiredPlan==="RESEARCH")
  return {status:"PLAN_UNAVAILABLE",requiredPlan:"RESEARCH"};
 if(requiredPlan==="FREE")return {status:"GRANTED",requiredPlan};
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  .test(ownerId)||!chartsServiceReady())
  return {status:"UNAVAILABLE",requiredPlan};
 try{
  const client=chartsServiceClient();
  const [active,legacy,stars]=await Promise.all([
   client.from("vc_billing_memberships")
    .select("user_id,plan_code,status,active_from,active_until")
    .eq("user_id",ownerId).maybeSingle(),
   client.from("vc_entitlements")
    .select("user_id,tier,active_until")
    .eq("user_id",ownerId).maybeSingle(),
   readChartsStarsAccess(client,ownerId),
  ]);
  // Never downgrade a backend error into a FREE/PLAN_REQUIRED judgment.
  if(active.error||legacy.error)
   return {status:"UNAVAILABLE",requiredPlan};
  const webTier=resolveChartsOwnerTier(ownerId,active.data,legacy.data);
  const useStars=preferChartsStarsAccess(webTier,active.data?.active_until??legacy.data?.active_until,stars);
  const access=decideChartsCapability({ownerId,
   membership:useStars?stars:active.data,legacy:legacy.data,capability});
  return {status:access.decision==="ALLOW"?"GRANTED":access.decision,
   requiredPlan:access.requiredPlan};
 }catch{return {status:"UNAVAILABLE",requiredPlan};}
}
