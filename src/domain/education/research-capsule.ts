/**
 * Portable local research capsule. SHA-256 detects accidental modification;
 * it is NOT an exchange signature, source-authentication proof or immutable log.
 * No database or network calls are made by these functions.
 */
import {readCloseCsv,runWalkForwardResearch,type CsvSeries} from "./research-lab.ts";
import type {VenueResearchSeries} from "./market-history-normalization.ts";

const UTF8=new TextEncoder();
const hex=(bytes:Uint8Array)=>Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
async function sha256(plain:string){
  if(!globalThis.crypto?.subtle)throw new Error("Secure browser crypto unavailable for SHA-256");
  const bytes=await globalThis.crypto.subtle.digest("SHA-256",UTF8.encode(plain));
  return hex(new Uint8Array(bytes));
}
export function researchSourceStatement(series:CsvSeries){
  const venue=series.kind==="venue"?(series as VenueResearchSeries):null;
  return {
    category:series.kind,
    originalLabel:series.label,
    venue:venue?.venue??null,
    instrument:venue?.instrument??null,
    interval:venue?.interval??null,
    contract:venue?.contract??null,
    retrievedAt:venue?new Date(venue.fetchedAt).toISOString():null,
    // A later replay cannot establish source truth from this metadata alone.
    independentlyAuthenticated:false,
  };
}
export async function createResearchCapsule(series:CsvSeries,feeBps:number,createdAt=new Date().toISOString()){
  const report=runWalkForwardResearch(series,feeBps);
  const payload={
    version:1 as const,createdAt,
    method:"VETO-ACADEMY-SMA-WALK-FORWARD-v1" as const,
    source:researchSourceStatement(series),
    rows:series.rows.map(r=>[r.time,r.close] as const),
    settings:{oneWayFeeBps:report.feeBps,trainBars:90,testBars:30,candidates:[3,5,8] as const},
    research:{verdict:report.verdict,folds:report.folds,
      linkedOosReturnPct:report.linkedOosReturnPct,
      linkedBenchmarkReturnPct:report.linkedBenchmarkReturnPct,
      linkedDoubleFeeReturnPct:report.linkedDoubleFeeReturnPct},
    warning:"Local SHA-256 is only a file integrity checksum, NOT an exchange attestation, signed audit log, statistically proven edge or investment advice.",
  };
  return {payload,sha256:await sha256(JSON.stringify(payload))};
}
export async function validateResearchCapsule(raw:string):Promise<{series:CsvSeries;feeBps:number;hash:string}>{
  if(raw.length>550_000)throw new Error("Capsule larger than 550KB");
  let content:unknown;
  try{content=JSON.parse(raw);}catch{throw new Error("Invalid capsule JSON");}
  if(!content||typeof content!=="object")throw new Error("Invalid capsule");
  const c=content as Record<string,unknown>;
  const payload=c["payload"] as Record<string,unknown>|undefined;
  if(!payload||payload["version"]!==1||payload["method"]!=="VETO-ACADEMY-SMA-WALK-FORWARD-v1"
    ||typeof c["sha256"]!=="string"||!/^[0-9a-f]{64}$/.test(c["sha256"]))
    throw new Error("Invalid capsule schema or digest");
  const computed=await sha256(JSON.stringify(payload));
  if(computed!==c["sha256"])throw new Error("Capsule SHA-256 mismatch");
  if(!Array.isArray(payload["rows"])||payload["rows"].length<140||payload["rows"].length>5000)
    throw new Error("Invalid archived row count");
  const pairs=payload["rows"];
  const lines=["timestamp,close"];
  for(const pair of pairs){
    if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=="number"||typeof pair[1]!=="number"
      ||!Number.isFinite(pair[0])||!Number.isFinite(pair[1])||pair[1]<=0)
      throw new Error("Invalid archived price");
    if(!Number.isInteger(pair[0])||pair[0]<0)throw new Error("Invalid archived timestamp");
    lines.push(new Date(pair[0]).toISOString().replace(/\.000Z$/,"Z")+","+pair[1]);
  }
  const checked=readCloseCsv(lines.join("\n"));
  const settings=payload["settings"] as Record<string,unknown>|undefined;
  const fee=Number(settings?.["oneWayFeeBps"]);
  if(!settings||typeof settings["oneWayFeeBps"]!=="number"||!Number.isFinite(fee)||fee<0||fee>100
    ||settings["trainBars"]!==90||settings["testBars"]!==30
    ||!Array.isArray(settings["candidates"])||settings["candidates"].join(",")!=="3,5,8")
    throw new Error("Invalid research settings");
  // Ignore any claiming-to-be-verified venue details in the capsule.
  // A replay is now explicitly LOCAL UNVERIFIED DATA, never live venue evidence.
  const series:CsvSeries={...checked,label:"REPLAYED CAPSULE · UNVERIFIED SOURCE · LOCAL ONLY",kind:"uploaded"};
  const rerun=runWalkForwardResearch(series,fee);
  const saved=payload["research"] as Record<string,unknown>|undefined;
  if(!saved||saved["verdict"]!==rerun.verdict
    ||JSON.stringify(saved["folds"])!==JSON.stringify(rerun.folds)
    ||saved["linkedOosReturnPct"]!==rerun.linkedOosReturnPct
    ||saved["linkedBenchmarkReturnPct"]!==rerun.linkedBenchmarkReturnPct
    ||saved["linkedDoubleFeeReturnPct"]!==rerun.linkedDoubleFeeReturnPct)
    throw new Error("Archived research no longer matches computed results");
  return {series,feeBps:fee,hash:computed};
}
