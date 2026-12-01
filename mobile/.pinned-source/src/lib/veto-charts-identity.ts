/**
 * VETO Charts V73 standalone consumer identity.
 * Intentionally NOT the institutional Decision Command Supabase client.
 * Only a browser-safe publishable key is allowed here.
 */
import {createClient, type SupabaseClient} from "@supabase/supabase-js";
import {verifiedVetoChartsPublicConfig, verifiedVetoChartsQaConfig} from "@/domain/veto-charts-public-origin";
const isolatedReview = import.meta.env.VITE_CHARTS_REVIEW === "true" &&
  import.meta.env["VITE_VETO_CHARTS_ISOLATED_QA_IDENTITY"] === "true";
const url = import.meta.env.VITE_VETO_CHARTS_SUPABASE_URL;
const key = import.meta.env.VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY;
const config = isolatedReview
  ? verifiedVetoChartsQaConfig(typeof window === "undefined" ? "" : window.location.origin, url, key)
  : verifiedVetoChartsPublicConfig(url, key);
export const chartsWorkstationCloudReady =
  import.meta.env["VITE_VETO_CHARTS_WORKSTATION_CLOUD_READY"] === "true";
let singleton:SupabaseClient|null=null;
export function vetoChartsSupabase():SupabaseClient|null {
  if (!config) return null;
  singleton??=createClient(config.url,config.publishableKey,{
    auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true},
    global:{headers:{"X-Client-Info":"veto-charts-v73"}},
  });
  return singleton;
}
export function vetoChartsTelegramEndpoint():string|null {
  if(!config)return null;
  return config.url+"/functions/v1/veto-charts-telegram";
}
export function vetoChartsPublishableKey():string {return config?.publishableKey??"";}
export function readTelegramInitData():string {
  if(typeof window==="undefined")return "";
  const maybe=window as Window&{Telegram?:{WebApp?:{initData?:string,ready?:()=>void,expand?:()=>void}}};
  return maybe.Telegram?.WebApp?.initData??"";
}
export function normalizeMarketSymbol(value:string):string|null {
  const v=value.trim().toUpperCase();
  return /^[A-Z0-9._-]{1,24}$/.test(v)?v:null;
}
