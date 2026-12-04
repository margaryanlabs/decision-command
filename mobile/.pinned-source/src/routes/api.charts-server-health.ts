import { createFileRoute } from "@tanstack/react-router";
import { vetoChartsPublicServerConfig,vetoChartsOwnerStorageConfig } from "@/lib/veto-charts-auth.server";
import { chartPriceAlertsEnabled } from "@/lib/chart-price-alerts.server";

const headers={
 "Cache-Control":"no-store",
 "X-Content-Type-Options":"nosniff",
 "Referrer-Policy":"no-referrer",
};
/** Deploy-stage liveness only. Does not imply DB migration, owner access,
 * working SMTP, trading readiness, verified source or live performance. */
export const Route=createFileRoute("/api/charts-server-health")({
 server:{handlers:{GET:async()=>{
   const publicConfig=vetoChartsPublicServerConfig();
   if(!publicConfig)return Response.json({
     status:"not_ready",service:"veto-charts-api-v124",
     chartsIdentity:"NOT_CONFIGURED",authorizesTrade:false,
   },{status:503,headers});
   return Response.json({
     status:"ok",service:"veto-charts-api-v124",
     deployment:/^[0-9a-f]{40}$/.test(process.env["RENDER_GIT_COMMIT"] ?? "")
       ? process.env["RENDER_GIT_COMMIT"] : null,
     chartsIdentity:"CHARTS_ONLY",
     priceAlertsEnabled:chartPriceAlertsEnabled(),
     memoryStore:vetoChartsOwnerStorageConfig()?"CONFIGURED_UNVERIFIED":"NOT_CONFIGURED",
     prospectiveWritesEnabled:process.env["VETO_CHART_MEMORY_WRITE_ENABLED"]==="true",
     institutionalPrivateLink:"NOT_CONNECTED",
     authorizesTrade:false,
   },{status:200,headers});
 } }},
});
