import type {SupabaseClient} from "@supabase/supabase-js";
import {resolveChartsOwnerTier,type VetoChartsTier} from "../domain/veto-charts-tier-access.ts";

export type StarsAccess={
  user_id:string;plan_code:"PLUS"|"PRO";status:"active"|"cancel_at_period_end";active_from:string;active_until:string;
};
export async function readChartsStarsAccess(client:SupabaseClient,ownerId:string):Promise<StarsAccess|null>{
  if(process.env["VETO_TELEGRAM_STARS_ENTITLEMENTS"]!=="true")return null;
  const {data,error}=await client.from("vc_telegram_active_stars")
    .select("user_id,plan_code,status,active_from,active_until").eq("user_id",ownerId).maybeSingle();
  if(error)throw new Error("STARS_ENTITLEMENTS_UNAVAILABLE");
  if(data===null)return null;
  if(!data||data.user_id!==ownerId||(data.plan_code!=="PLUS"&&data.plan_code!=="PRO"))throw Error("STARS_ENTITLEMENTS_INVALID");
  if(resolveChartsOwnerTier(ownerId,data,null)==="FREE")return null;
  return data as StarsAccess;
}
export function preferChartsStarsAccess(web:VetoChartsTier,webEnds:unknown,stars:StarsAccess|null){
  if(!stars)return false;
  return web==="FREE"||web==="PLUS"&&stars.plan_code==="PRO"||
    web===stars.plan_code&&typeof webEnds==="string"&&Date.parse(stars.active_until)>Date.parse(webEnds);
}
