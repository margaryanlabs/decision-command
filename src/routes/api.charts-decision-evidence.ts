import {createFileRoute} from "@tanstack/react-router";
import {verifyVetoChartsUser} from "@/lib/veto-charts-auth.server";
import {readOwnedChartDecisionEvidence} from "@/lib/chart-prospective-memory.server";
import {publicMemoryFailureCode} from "@/domain/veto-charts-v123-memory-readiness";

/**
 * VETO V122 / bounded owner-only receipt lookup.
 *
 * This exposes ONLY prospective Charts receipts, not institutional-private
 * decision authority or cross-project users. A foreign receipt ID is a 404,
 * indistinguishable from a missing ID. No public, POST or execution handler.
 */
const HEADERS={
  "Cache-Control":"private, no-store, max-age=0",
  "X-Content-Type-Options":"nosniff",
  "Referrer-Policy":"no-referrer",
  "Vary":"Authorization",
};
const reply=(payload:object,status:number)=>
  Response.json(payload,{status,headers:HEADERS});
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const Route=createFileRoute("/api/charts-decision-evidence")({
  server:{handlers:{
    GET:async({request})=>{
      const url=new URL(request.url);
      if([...url.searchParams.keys()].some(k=>k!=="receiptId")||
         url.searchParams.getAll("receiptId").length!==1||
         !UUID.test(url.searchParams.get("receiptId")??""))
        return reply({ok:false,code:"INVALID_REQUEST"},400);
      let user;
      try {user=await verifyVetoChartsUser(request);}
      catch{return reply({ok:false,code:"AUTH_UNAVAILABLE"},503);}
      if(!user)return reply({ok:false,code:"AUTH_REQUIRED"},401);
      try{
        const receiptId=url.searchParams.get("receiptId")!.toLowerCase();
        const result=await readOwnedChartDecisionEvidence(user.id,receiptId);
        if(result.status==="NOT_FOUND")return reply({ok:false,code:"NOT_FOUND"},404);
        if(result.status==="INVALID_REQUEST")return reply({ok:false,code:"INVALID_REQUEST"},400);
        if(result.status!=="OK"){
          const code=publicMemoryFailureCode(result.status);
          return reply({ok:false,code:
            code==="MEMORY_NOT_READY"?code:"EVIDENCE_UNAVAILABLE"},503);
        }
        const verified=await verifyVetoChartsUser(request);
        if(verified?.id!==user.id)return reply({ok:false,code:"AUTH_REQUIRED"},401);
        return reply({ok:true,evidence:result.evidence},200);
      }catch{
        // Never leak remote database errors, internal owner IDs, or credentials.
        return reply({ok:false,code:"EVIDENCE_UNAVAILABLE"},503);
      }
    },
  }},
});
