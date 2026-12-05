import "@tanstack/react-start/server-only";
import {chartsServiceClient,chartsServiceReady,verifyChartsOwner} from "./veto-charts-billing.server";
import {decodeUhiWallet,validWalletRequest} from "../domain/veto-uhi-wallet";

const headers={"Cache-Control":"private, no-store","Vary":"Authorization","X-Content-Type-Options":"nosniff"};
const error=(code:string,status:number)=>Response.json({code},{status,headers});
/** No grants or mutations. Use the same consumer project and owner as billing. */
export async function readUhiWallet(request:Request,verifiedActor:string,payload:unknown):Promise<Response>{
 if(process.env["VETO_UHI_WALLET_READ_ENABLED"]!=="true")return error("UNAVAILABLE",404);
 if(!validWalletRequest(payload))return error("INVALID_REQUEST",400);
 if(!chartsServiceReady())return error("WALLET_UNAVAILABLE",503);
 try{
  const owner=await verifyChartsOwner(request);
  if(!owner||owner.id!==verifiedActor)return error("AUTH_REQUIRED",401);
  const {data,error:rpcError}=await chartsServiceClient().rpc("uhi_credit_balance",{p_actor:owner.id});
  if(rpcError)return error("WALLET_UNAVAILABLE",503);
  const view=decodeUhiWallet(data);
  return view?Response.json(view,{headers}):error("WALLET_UNAVAILABLE",503);
 }catch{return error("WALLET_UNAVAILABLE",503);}
}
