import "@tanstack/react-start/server-only";
import {chartsServiceClient,chartsServiceReady,verifyChartsOwner} from "./veto-charts-billing.server";
import {budgetView,founderAllowed} from "../domain/veto-uhi-founder";
import {validWalletRequest} from "../domain/veto-uhi-wallet";
const headers={"Cache-Control":"private, no-store","Vary":"Authorization","X-Content-Type-Options":"nosniff"};
const fail=(code:string,status:number)=>Response.json({code},{status,headers});
/** Independent founder allowlist in addition to the operator gateway. No writes. */
export async function readUhiFounder(request:Request,actor:string,payload:unknown):Promise<Response>{
 const ids=process.env["VETO_UHI_FOUNDER_IDS"]??"";
 if(process.env["VETO_UHI_FOUNDER_REPORT_ENABLED"]!=="true"||!founderAllowed(actor,ids))return fail("UNAVAILABLE",404);
 if(!validWalletRequest(payload))return fail("INVALID_REQUEST",400);
 if(!chartsServiceReady())return fail("FOUNDER_UNAVAILABLE",503);
 try{
  const owner=await verifyChartsOwner(request);
  if(!owner||owner.id!==actor||!founderAllowed(owner.id,ids))return fail("AUTH_REQUIRED",401);
  const {data,error}=await chartsServiceClient().rpc("uhi_founder_budget_snapshot");
  // Unknown ledger is not a zero balance. Revenue and profit are not established.
  const budget=!error&&budgetView(data)?data:null;
  return Response.json({version:"uhi-founder-v1",asOf:new Date().toISOString(),budget,
    actualRevenue:null,actualContribution:null,retention:null,executionAuthority:false},{headers});
 }catch{return fail("FOUNDER_UNAVAILABLE",503);}
}
