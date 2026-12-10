import "@tanstack/react-start/server-only";
import {verifyVetoChartsUser} from "./veto-charts-auth.server";
import type {HelixResearchHost} from "../domain/veto-helix-research-host.mjs";
let host:HelixResearchHost|null=null;
let startup:Promise<void>|null=null;
let stopping=false;
const enabled=()=>["development","test"].includes(process.env["NODE_ENV"]??"")&&process.env["VETO_HELIX_RESEARCH_HOST_MODE"]==="LOCAL_QA"&&process.env["VETO_HELIX_RESEARCH_READ_ENABLED"]==="true";
const unavailable=(status:number)=>Response.json({code:"UNAVAILABLE"},{status,headers:{"Cache-Control":"private, no-store","Vary":"Authorization","X-Content-Type-Options":"nosniff"}});
/** Invoked only by the host startup hook, never by an HTTP request. */
export function startHelixResearchQaHost():Promise<void>{
 if(!enabled()||stopping)return Promise.resolve();
 if(!startup)startup=(async()=>{
  const {createHelixResearchHost}=await import("../domain/veto-helix-research-host.mjs");
  if(stopping||!enabled())return;
  host=createHelixResearchHost({env:process.env,verifyUser:verifyVetoChartsUser});
  host.start();
 })().catch(()=>{host=null;});
 return startup;
}
export async function stopHelixResearchQaHost(){
 stopping=true;
 await startup;
 if(host)await host.stop();
}
export async function handleHelixResearchQaRead(request:Request){
 if(!enabled())return unavailable(404);
 if(stopping||!host)return unavailable(503);
 return host.handle(request);
}
