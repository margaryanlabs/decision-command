import {createFileRoute} from "@tanstack/react-router";
import {verifyVetoChartsUser} from "@/lib/veto-charts-auth.server";
import {checkHelixPrivateAccess} from "@/lib/veto-helix-paid-access.server";

/**
 * Read-only HELIX presentation grant. Uses EXACT same owner-scoped access
 * decision as the existing managed live execution backend (including
 * explicitly configured, exact-owner pilot grants).
 *
 * This does not authorize any venue key, risk mandate, exchange order,
 * strategy release, billing charge or payment.
 */
const headers={
  "Cache-Control":"private, no-store, max-age=0",
  "Pragma":"no-cache",
  "Vary":"Authorization, Origin",
  "X-Content-Type-Options":"nosniff",
  "Referrer-Policy":"no-referrer",
};
const reply=(data:object,status:number)=>Response.json(data,{status,headers});

export const Route=createFileRoute("/api/helix-access")({
  server:{handlers:{
    GET:async({request})=>{
      let owner:Awaited<ReturnType<typeof verifyVetoChartsUser>>;
      try{owner=await verifyVetoChartsUser(request);}
      catch{return reply({ok:false,code:"AUTH_UNAVAILABLE"},503);}
      if(!owner?.id)return reply({ok:false,code:"AUTH_REQUIRED"},401);
      const access=await checkHelixPrivateAccess(owner.id);
      if(access==="UNAVAILABLE")return reply({ok:false,code:"ACCESS_UNAVAILABLE"},503);
      return reply({
        ok:true,
        helixGranted:access==="GRANTED",
        liveOrderAuthorized:false,
        source:"HELIX_OWNER_SERVER_ACCESS",
      },200);
    },
  }},
});
