/**
 * HELIX-only server gate: exact Charts Auth owner, never caller-provided plan.
 * Payment proof does not imply strategy alpha or LIVE order authority.
 */
import "@tanstack/react-start/server-only";
import {chartsServiceClient,chartsServiceReady} from "./veto-charts-billing.server";
import {resolveHelixPrivateAccess,exactOwnerHelixPilotAccess,type HelixPaidAccess}
 from "../domain/veto-helix-paid-access";
export type HelixServerAccess=HelixPaidAccess|"UNAVAILABLE";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function checkHelixPrivateAccess(ownerId:string):Promise<HelixServerAccess>{
 if(!UUID.test(ownerId)||!chartsServiceReady())return "UNAVAILABLE";
 // Explicit exact-owner, server-only pilot entitlement. Never grant other users.
 if(exactOwnerHelixPilotAccess(ownerId,process.env))return "GRANTED";
 try{
  const {data,error}=await chartsServiceClient().from("vc_billing_memberships")
   .select("user_id,plan_code,status,active_from,active_until")
   .eq("user_id",ownerId).maybeSingle();
  if(error)return "UNAVAILABLE";
  return resolveHelixPrivateAccess(ownerId,data);
 }catch{return "UNAVAILABLE";}
}
