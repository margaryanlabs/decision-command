/**
 * Financial Frontier ↔ VETO Academy research handoff, v1.
 *
 * This is a portable, self-described, CHECKSUMMED review packet, not a signed
 * exchange record or authority to deploy a trading strategy. Import ALWAYS
 * downgrades provenance to local unverified data and recalculates all metrics.
 * No HTTP, database, account, bot or order APIs are reachable from this module.
 */
import type {CsvSeries} from "./research-lab.ts";
import type {VenueResearchSeries} from "./market-history-normalization.ts";
import {
  runQuantVolatilityProtocol,
  type QuantLookback,
  type QuantResult,
} from "./quant-volatility-protocol.ts";

const MAX_PACKET_BYTES=600_000;
const METHOD="VETO-FRONTIER-EVIDENCE-QUANT-VOL-010-v1";
const hex=(bytes:Uint8Array)=>Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
async function hashPayload(payload:unknown){
  if(!globalThis.crypto?.subtle)throw new Error("Browser SHA-256 unavailable");
  const bytes=new TextEncoder().encode(JSON.stringify(payload));
  return hex(new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256",bytes)));
}
function summaryOf(r:QuantResult){
  return {
    verdict:r.verdict,
    validation:r.validation,
    dataAuthenticity:r.dataAuthenticity,
    observations:r.observations,
    candleIntervalMs:r.candleIntervalMs,
    trainBoundary:r.trainBoundary,
    lookback:r.lookback,
    testObservations:r.testObservations,
    trainingThresholdPercent:r.trainingThresholdPercent,
    high:r.high,
    low:r.low,
    meanDifferencePercentPoints:r.meanDifferencePercentPoints,
    blockResampledExploratoryRange90:r.blockResampledExploratoryRange90,
    bootstrapAssumption:r.bootstrapAssumption,
    methodology:r.methodology,
  };
}

export async function createFrontierEvidencePacket(
  series:CsvSeries,
  lookback:QuantLookback,
  createdAt=new Date().toISOString(),
){
  if(!Number.isFinite(Date.parse(createdAt))||Number.isNaN(Date.parse(createdAt)))
    throw new Error("Invalid creation timestamp");
  const run=runQuantVolatilityProtocol(series,lookback);
  const venue=series.kind==="venue"?(series as VenueResearchSeries):null;
  const payload={
    schemaVersion:1 as const,
    method:METHOD,
    hypothesisId:"ACADEMY-Q010-TRAILING-VOL-NEXT-ABS-RETURN" as const,
    createdAt,
    // Source assertions here are RECORDED metadata, not an exchange signature.
    source:{
      sourceCategory:series.kind,
      label:series.label.slice(0,110),
      claimedVenue:venue?.venue??null,
      claimedInstrument:venue?.instrument??null,
      claimedInterval:venue?.interval??null,
      claimedContract:venue?.contract??null,
      fetchedAt:venue?new Date(venue.fetchedAt).toISOString():null,
      sourceAuthenticated:false as const,
    },
    lookback,
    rows:series.rows.map(r=>[r.time,r.close] as const),
    result:summaryOf(run),
    reviewPolicy:{
      status:"QUARANTINED_RESEARCH_ONLY" as const,
      autoPromotion:false as const,
      canTrade:false as const,
      reviewRequired:true as const,
      statisticalValidation:"NOT_STATISTICALLY_VALIDATED" as const,
      warning:"Checksum is local integrity only, never an exchange signature, independent replication or evidence of tradable alpha.",
    },
  };
  return {payload,sha256:await hashPayload(payload)};
}

type Payload=Awaited<ReturnType<typeof createFrontierEvidencePacket>>["payload"];
export type FrontierReview={
  series:CsvSeries;
  lookback:QuantLookback;
  result:QuantResult;
  checksum:string;
  claimedSourceCategory:string;
  claimedVenue:string|null;
  createdAt:string;
  status:"QUARANTINED_RESEARCH_ONLY";
  autoPromotion:false;
  canTrade:false;
  sourceAuthenticated:false;
  independentlyValidated:false;
};

export async function inspectFrontierEvidencePacket(raw:string):Promise<FrontierReview>{
  if(typeof raw!=="string"||raw.length>MAX_PACKET_BYTES)throw new Error("Research packet exceeds 600 KB");
  let parsed:unknown;
  try{parsed=JSON.parse(raw)}catch{throw new Error("Invalid research packet JSON")}
  if(!parsed||typeof parsed!=="object")throw new Error("Invalid research packet");
  const obj=parsed as Record<string,unknown>;
  if(!obj["payload"]||typeof obj["payload"]!=="object"||typeof obj["sha256"]!=="string"||
    !/^[a-f0-9]{64}$/.test(obj["sha256"]))throw new Error("Research packet schema/digest missing");
  const payload=obj["payload"] as Partial<Payload>;
  if(payload.schemaVersion!==1||payload.method!==METHOD||
    payload.hypothesisId!=="ACADEMY-Q010-TRAILING-VOL-NEXT-ABS-RETURN"||
    ![10,20,40].includes(payload.lookback as number)||
    typeof payload.createdAt!=="string"||!Number.isFinite(Date.parse(payload.createdAt)))
    throw new Error("Unsupported research packet protocol");
  if(!payload.reviewPolicy||
    payload.reviewPolicy.status!=="QUARANTINED_RESEARCH_ONLY"||
    payload.reviewPolicy.canTrade!==false||
    payload.reviewPolicy.autoPromotion!==false||
    payload.reviewPolicy.reviewRequired!==true||
    payload.reviewPolicy.statisticalValidation!=="NOT_STATISTICALLY_VALIDATED"||
    !payload.source||payload.source.sourceAuthenticated!==false)
    throw new Error("Research governance flags are invalid");
  const checksum=await hashPayload(payload);
  if(checksum!==obj["sha256"])throw new Error("Research packet SHA-256 mismatch");
  if(!Array.isArray(payload.rows)||payload.rows.length<140||payload.rows.length>5000)
    throw new Error("Invalid research packet observations");
  const rows=payload.rows.map((pair)=>{
    if(!Array.isArray(pair)||pair.length!==2||!Number.isSafeInteger(pair[0])||
      !Number.isFinite(pair[1])||pair[1]<=0||pair[0]<0)
      throw new Error("Invalid row in research packet");
    return {time:pair[0],close:pair[1]};
  });
  // This is a security-critical trust boundary. Even a formerly public
  // venue series becomes unverified after local download/re-upload.
  const series:CsvSeries={
    rows,kind:"uploaded",label:"FRONTIER HANDOFF · REPLAYED · UNVERIFIED LOCAL SOURCE",
  };
  const result=runQuantVolatilityProtocol(series,payload.lookback as QuantLookback);
  if(!payload.result||JSON.stringify(summaryOf(result))!==JSON.stringify(payload.result))
    throw new Error("Research packet result does not reproduce");
  const source=payload.source;
  return {
    series,lookback:payload.lookback as QuantLookback,result,
    checksum,createdAt:payload.createdAt,
    claimedSourceCategory:String(source.sourceCategory??"unknown").slice(0,40),
    claimedVenue:typeof source.claimedVenue==="string"?source.claimedVenue.slice(0,80):null,
    status:"QUARANTINED_RESEARCH_ONLY",autoPromotion:false,canTrade:false,
    sourceAuthenticated:false,independentlyValidated:false,
  };
}
