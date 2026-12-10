import {isAbsolute} from "node:path";
import {realpathSync,statSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {openHelixResearchRuntime} from "./veto-helix-research-runtime.mjs";
import {createHelixPrivateResearchService,parseHelixResearchReadConfig} from "./veto-helix-private-research-service.mjs";
const headers={"Cache-Control":"private, no-store","Vary":"Authorization","X-Content-Type-Options":"nosniff"};
const reply=(code,status)=>Response.json({code},{status,headers});
/** Local QA host only. No production enablement, no request-derived file path. */
export function createHelixResearchHost({env={},verifyUser,openRuntime=openHelixResearchRuntime}={}){
 let phase="NEW",runtime=null,service=null,closing=null;
 function start(){
  if(phase!=="NEW")return status();
  if(env.NODE_ENV!=="development"&&env.NODE_ENV!=="test"||env.VETO_HELIX_RESEARCH_HOST_MODE!=="LOCAL_QA"){phase="DISABLED";return status();}
  const config=parseHelixResearchReadConfig(env),path=env.VETO_HELIX_RESEARCH_QA_DB;
  if(!config||typeof verifyUser!=="function"||typeof path!=="string"||!isAbsolute(path)){phase="FAILED";return status();}
  try{
   const file=realpathSync(path);if(!statSync(file).isFile())throw Error("INVALID_QA_FILE");
   // Refuse absent or uninitialized DB; never manufacture an empty history.
   const probe=new DatabaseSync(file,{readOnly:true});try{
    const names=new Set(probe.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r=>r.name));
    if(!["research_jobs","research_requests","research_evidence"].every(k=>names.has(k)))throw Error("UNINITIALIZED_QA_DB");
   }finally{probe.close();}
   runtime=openRuntime(file);service=createHelixPrivateResearchService({runtime,config,verifyUser});phase="OPEN";
  }catch{phase="FAILED";}
  return status();
 }
 function status(){return Object.freeze({phase,sourceReady:phase==="OPEN"&&service?.status().sourceReady===true,productionAuthorized:false,paperAuthorized:false,liveAuthorized:false});}
 async function handle(request){if(phase!=="OPEN")return reply("UNAVAILABLE",phase==="NEW"||phase==="DISABLED"?404:503);return service.handle(request);}
 function stop(){
  if(closing)return closing;
  if(phase==="CLOSED")return Promise.resolve(status());
  service?.stop();phase="STOPPING";
  closing=(async()=>{try{if(!runtime){phase="CLOSED";}else{const result=await runtime.shutdown();phase=result.status==="CLOSED"?"CLOSED":"STOP_INCOMPLETE";}}catch{phase="STOP_INCOMPLETE";}return status();})().finally(()=>{closing=null;});
  return closing;
 }
 return Object.freeze({start,handle,stop,status});
}
