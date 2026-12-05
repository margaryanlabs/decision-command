import "@tanstack/react-start/server-only";
import {chartsServiceClient,chartsServiceReady,verifyChartsOwner} from "./veto-charts-billing.server";
import {recoverForOwner} from "../domain/veto-uhi-recovery";
const headers={"Cache-Control":"private, no-store","Vary":"Authorization","X-Content-Type-Options":"nosniff"};
/** Owner-requested retrieval only. Never invokes a model or requires active payment. */
export async function readUhiRecovery(request:Request,actor:string,payload:unknown):Promise<Response>{
 const enabled=process.env["VETO_UHI_RECOVERY_ENABLED"]==="true";
 const result=await recoverForOwner(enabled,actor,payload,{
  verify:async()=>{
   if(!chartsServiceReady())throw Error("RECOVERY_UNAVAILABLE");
   return verifyChartsOwner(request);
  },
  read:async(owner,conversation,turn)=>{
   const {data,error}=await chartsServiceClient().rpc("uhi_recover_saved_response",{
    p_actor:owner,p_conversation:conversation,p_request:turn
   });
   if(error)throw Error("RECOVERY_UNAVAILABLE");
   return data;
  }
 });
 return Response.json(result.body,{status:result.status,headers});
}
