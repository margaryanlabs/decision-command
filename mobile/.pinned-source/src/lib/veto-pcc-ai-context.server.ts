import "@tanstack/react-start/server-only";
import {verifyVetoChartsUser} from "@/lib/veto-charts-auth.server";
import {listProspectiveChartReceipts} from "@/lib/chart-prospective-memory.server";
import {parsePccAiContextRequest,projectPccAiDecisionContext} from "@/domain/veto-pcc-ai-context";

/** Internal, unmounted integration seam. No public route or AI gateway calls.
 * A future consumer dialogue handler must separately enforce its access policy
 * and obtain explicit consent before invoking this helper. Default disabled. */
export async function preparePccAiDecisionContext(request:Request,input:unknown){
 if(process.env["VETO_PCC_AI_CONTEXT_ENABLED"]!=="true")return {status:"DISABLED" as const};
 const scope=parsePccAiContextRequest(input);
 if(!scope)return {status:"INVALID_SCOPE" as const};
 try{
  const user=await verifyVetoChartsUser(request);
  if(!user)return {status:"AUTH_REQUIRED" as const};
  const archive=await listProspectiveChartReceipts(user.id);
  if(archive.status!=="OK")return {status:"MEMORY_UNAVAILABLE" as const};
  const context=projectPccAiDecisionContext(scope,archive.receipts,Date.now());
  if(!context)return {status:"MEMORY_INTEGRITY_FAILED" as const};
  const verified=await verifyVetoChartsUser(request);
  if(!verified||verified.id!==user.id)return {status:"AUTH_REQUIRED" as const};
  return {status:"READY" as const,context};
 }catch{return {status:"UNAVAILABLE" as const};}
}
