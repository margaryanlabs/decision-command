/**
 * Versioned local Discovery 011 capsule. SHA-256 is a corruption check,
 * not an exchange signature or trusted/immutable research registry.
 * Replays ALWAYS reclassify their source as unverified local material.
 */
import {runDiscoveryBench,discoveryCore,type DiscoveryResult} from "./discovery-bench.ts";
import type {CsvSeries} from "./research-lab.ts";
export const DISCOVERY_CAPSULE_MAX=700_000;
const PROTOCOL="VETO-DISCOVERY-CAPSULE-011-v1";
const toHex=(bytes:Uint8Array)=>[...bytes].map(b=>b.toString(16).padStart(2,"0")).join("");
async function digest(value:unknown):Promise<string>{
 if(!globalThis.crypto?.subtle)throw new Error("Local SHA-256 unavailable");
 const data=new TextEncoder().encode(JSON.stringify(value));
 const hash=await globalThis.crypto.subtle.digest("SHA-256",data);
 return toHex(new Uint8Array(hash));
}
export async function createDiscoveryCapsule(series:CsvSeries,createdAt=new Date().toISOString()){
 if(!Number.isFinite(Date.parse(createdAt)))throw new Error("Invalid research timestamp");
 const result=runDiscoveryBench(series);
 const payload={
  schemaVersion:1 as const,protocol:PROTOCOL,createdAt,
  hypothesis:"PAST_ONLY_VOLATILITY_MAGNITUDE_BENCH" as const,
  source:{originalCategory:series.kind,originalLabel:series.label.slice(0,110),independentlyAuthenticated:false as const},
  data:series.rows.map(r=>[r.time,r.close] as const),
  report:discoveryCore(result),
  governance:{
   scientificStatus:"NOT_STATISTICALLY_VALIDATED" as const,
   humanReviewRequired:true as const,
   automaticPromotion:false as const,
   tradingEnabled:false as const,
   reviewScope:"LOCAL_EDUCATIONAL_ONLY" as const,
  },
 };
 return {payload,sha256:await digest(payload)};
}
type Capsule=Awaited<ReturnType<typeof createDiscoveryCapsule>>;
export async function replayDiscoveryCapsule(raw:string):Promise<{
 series:CsvSeries;result:DiscoveryResult;sha256:string;originalCategory:string;originAuthenticated:false;
 promotionAllowed:false;canTrade:false;
}>{
 if(typeof raw!=="string"||raw.length>DISCOVERY_CAPSULE_MAX)throw new Error("Capsule exceeds 700 KB");
 let body:unknown;
 try{body=JSON.parse(raw)}catch{throw new Error("Invalid capsule JSON")}
 if(!body||typeof body!=="object")throw new Error("Invalid research capsule");
 const doc=body as Record<string,unknown>,value=doc["payload"];
 if(!value||typeof value!=="object"||typeof doc["sha256"]!=="string"||!/^[0-9a-f]{64}$/.test(doc["sha256"]))
  throw new Error("Invalid capsule schema/digest");
 const p=value as Partial<Capsule["payload"]>;
 if(p.schemaVersion!==1||p.protocol!==PROTOCOL||p.hypothesis!=="PAST_ONLY_VOLATILITY_MAGNITUDE_BENCH"||
   typeof p.createdAt!=="string"||!Number.isFinite(Date.parse(p.createdAt)))throw new Error("Unknown capsule protocol");
 if(!p.governance||p.governance.scientificStatus!=="NOT_STATISTICALLY_VALIDATED"||
   p.governance.humanReviewRequired!==true||p.governance.automaticPromotion!==false||
   p.governance.tradingEnabled!==false||p.governance.reviewScope!=="LOCAL_EDUCATIONAL_ONLY"||
   !p.source||p.source.independentlyAuthenticated!==false)throw new Error("Capsule violates research isolation");
 const checksum=await digest(p);
 if(checksum!==doc["sha256"])throw new Error("Capsule SHA-256 mismatch");
 if(!Array.isArray(p.data)||p.data.length<200||p.data.length>5000)throw new Error("Wrong capsule data size");
 const rows=p.data.map(r=>{
  if(!Array.isArray(r)||r.length!==2||!Number.isSafeInteger(r[0])||r[0]<0||
    !Number.isFinite(r[1])||r[1]<=0)throw new Error("Invalid capsule price/time");
  return {time:r[0],close:r[1]};
 });
 const series:CsvSeries={rows,kind:"uploaded",label:"REPLAYED DISCOVERY CAPSULE · UNVERIFIED LOCAL SOURCE"};
 const result=runDiscoveryBench(series);
 if(!p.report||JSON.stringify(p.report)!==JSON.stringify(discoveryCore(result)))
  throw new Error("Research results cannot be reproduced");
 return {series,result,sha256:checksum,originalCategory:String(p.source.originalCategory).slice(0,40),
   originAuthenticated:false,promotionAllowed:false,canTrade:false};
}
