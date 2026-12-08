import {createHelixResearchGateway} from "./veto-helix-research-gateway.mjs";
import {readHelixCommandPage} from "./veto-helix-command-read-model.mjs";
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const headers={"Cache-Control":"private, no-store","Vary":"Authorization","X-Content-Type-Options":"nosniff"};
const unavailable=()=>Response.json({code:"UNAVAILABLE"},{status:503,headers});
const claimed=new WeakSet();
/** Explicit startup configuration. No request-derived path, endpoint or owner. */
export function parseHelixResearchReadConfig(env){
 if(env?.VETO_HELIX_RESEARCH_READ_ENABLED!=="true")return null;
 const raw=env.VETO_HELIX_RESEARCH_READ_OWNERS;
 if(typeof raw!=="string"||raw.length>4096)return null;
 const owners=raw.split(",").map(x=>x.trim());
 if(owners.length<1||owners.length>32||!owners.every(uuid)||new Set(owners).size!==owners.length)return null;
 return Object.freeze({enabled:true,allowedOwners:Object.freeze(owners)});
}
/** In-process read bridge only. Runtime is owned by its trusted host, not this service.
 * One service per runtime object; stopping permanently revokes this bridge.
 * Never creates a database, starts work, exposes SQLite or mounts a route. */
export function createHelixPrivateResearchService({runtime,config,verifyUser,protectionOptions}={}){
 if(config?.enabled!==true||!Array.isArray(config.allowedOwners)||!config.allowedOwners.length||config.allowedOwners.length>32||!config.allowedOwners.every(uuid)||new Set(config.allowedOwners).size!==config.allowedOwners.length||typeof verifyUser!=="function"||!runtime?.snapshot||!runtime?.listJobs||!runtime?.inspect)throw Error("INVALID_PRIVATE_RESEARCH_SERVICE");
 if(runtime.snapshot().phase!=="OPEN"||claimed.has(runtime))throw Error("RUNTIME_NOT_ADMITTED");
 let phase="OPEN";
 function ready(){try{return phase==="OPEN"&&runtime.snapshot().phase==="OPEN";}catch{return false;}}
 const gateway=createHelixResearchGateway({enabled:true,allowedOwners:[...config.allowedOwners],verifyUser,protectionOptions,readPage:(owner,{after,limit,signal})=>{
  if(!ready()||signal.aborted)return {status:"BLOCKED",reason:"READ_SOURCE_UNAVAILABLE",page:null};
  return readHelixCommandPage(runtime,owner,{after,limit});
 }});
 claimed.add(runtime);
 async function handle(request){
  if(!ready())return unavailable();
  const response=await gateway(request);
  return ready()?response:unavailable();
 }
 return Object.freeze({handle,stop:()=>{phase="STOPPED";},status:()=>Object.freeze({phase,sourceReady:ready(),networkMounted:false,paperAuthorized:false,liveAuthorized:false})});
}
