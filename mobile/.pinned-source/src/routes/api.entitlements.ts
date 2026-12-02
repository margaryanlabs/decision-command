import {createFileRoute} from "@tanstack/react-router";
import {verifySupabaseUser} from "@/lib/supabase-auth.server";
import {institutionalPaymentsAllowed} from "@/lib/nowpayments.server";
import {resolvePublicSupabaseConfig} from "@/lib/supabase-public-config";

/**
 * A PRO badge is server-confirmed against the same canonical entitlement
 * table that signed payment IPNs write to. Unlike a privileged service role,
 * this read uses the already-verified user's JWT and strict owner-only RLS.
 * No server secret is required and a backend outage is never "FREE" or "PRO".
 */
export const Route=createFileRoute("/api/entitlements")({
  server:{handlers:{GET:async({request})=>{
    if (!institutionalPaymentsAllowed())
      return Response.json({ok:false,code:"WRONG_PRODUCT"}, {status:404,headers:{"cache-control":"no-store"}});
    const user=await verifySupabaseUser(request);
    if(!user)return Response.json({ok:false,code:"AUTH_REQUIRED"},{status:401});
    const token=request.headers.get("authorization");
    if(!token)return Response.json({ok:false,code:"AUTH_REQUIRED"},{status:401});
    const {url,publishableKey}=resolvePublicSupabaseConfig(
      process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
      process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    );
    try{
      const until=new Date().toISOString();
      const params=new URLSearchParams({
        select:"plan_id,expires_at,source_provider",
        status:"eq.active",
        expires_at:"gt."+until,
        order:"expires_at.desc",
        limit:"20",
      });
      const rows=await fetch(`${url}/rest/v1/veto_entitlements?${params}`,{
        signal:AbortSignal.timeout(8000),
        headers:{apikey:publishableKey,authorization:token},
      });
      if(!rows.ok)throw Error("ENTITLEMENT_READ_HTTP_"+rows.status);
      const entitlements:unknown=await rows.json();
      if(!Array.isArray(entitlements)||entitlements.some(x=>!x||typeof x!=="object"||
        typeof (x as Record<string,unknown>)['plan_id']!=="string"||
        typeof (x as Record<string,unknown>)['expires_at']!=="string"))throw Error("ENTITLEMENT_INVALID_PAYLOAD");
      const active=entitlements as Array<{plan_id:string;expires_at:string;source_provider:string}>;
      return Response.json({ok:true,entitlements:active,pro:active.some(row=>row.plan_id==="pro_monthly")},{
        headers:{"cache-control":"private, no-store"},
      });
    }catch{
      return Response.json({ok:false,code:"ENTITLEMENT_LOOKUP_FAILED"},{status:503,headers:{"cache-control":"no-store"}});
    }
  }}},
});
