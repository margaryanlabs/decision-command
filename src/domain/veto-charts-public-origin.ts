/** V130 browser-safe Charts project identity: no arbitrary or institutional origin. */
export const VETO_CHARTS_PUBLIC_ORIGIN =
 "https://zomtqhwbkzvgbaxfzxvs.supabase.co" as const;
export type VetoChartsPublicConfig={url:typeof VETO_CHARTS_PUBLIC_ORIGIN;publishableKey:string};
export function verifiedVetoChartsPublicConfig(
 url:unknown,key:unknown,
):VetoChartsPublicConfig|null{
 if(typeof url!=="string"||typeof key!=="string"||
    !/^sb_publishable_[A-Za-z0-9_-]{12,}$/.test(key))return null;
 let u:URL;
 try{u=new URL(url.trim());}catch{return null;}
 if(u.origin!==VETO_CHARTS_PUBLIC_ORIGIN||u.protocol!=="https:"||
    (u.pathname!=="/"&&u.pathname!=="")||
    u.username||u.password||u.search||u.hash)return null;
 return {url:VETO_CHARTS_PUBLIC_ORIGIN,publishableKey:key};
}
