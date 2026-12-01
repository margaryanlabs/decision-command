/**
 * Public MCP readout boundary. Input is an untrusted public-read-model packet;
 * output is intentionally narrow, source/date-gated and LLM-safe.
 * No arbitrary upstream properties, access keys, URLs, private user details,
 * stale/suppressed model actions or broker trading authority may escape.
 */
import {assessVetoMcpReadout} from "./veto-mcp-readout-assessment.ts";
const isObject=(v:unknown):v is Record<string,unknown>=>typeof v==="object"&&v!==null&&!Array.isArray(v);
const text=(v:unknown,max=100):string|null=>
  typeof v==="string"&&v.length>0&&!/[<>\u0000-\u001f]/.test(v)?v.slice(0,max):null;
const number=(v:unknown):number|null=>typeof v==="number"&&Number.isFinite(v)?v:null;
const codes=(v:unknown)=>Array.isArray(v)?
  v.filter((x):x is string=>typeof x==="string"&&/^[A-Z0-9_-]{2,70}$/.test(x)).slice(0,6):[];
const notes=(v:unknown)=>Array.isArray(v)?
  v.filter((x):x is string=>typeof x==="string"&&x.length<=180&&!/[<>\u0000-\u001f]/.test(x)).slice(0,5):[];
const match=(v:unknown,choices:string[]):string|null=>
  typeof v==="string"&&choices.includes(v)?v:null;

export function projectVetoMcpModelReadout(raw:unknown,nowMs=Date.now(),symbol="BTC") {
 const a=assessVetoMcpReadout(raw,nowMs,symbol);
 if(!isObject(raw)||a.verdict==="UNAVAILABLE")return null;
 const heartbeat=isObject(raw["heartbeat"])?raw["heartbeat"]:{};
 const marketState=isObject(raw["marketState"])?raw["marketState"]:{};
 const safety=isObject(raw["marketSafety"])?raw["marketSafety"]:{};
 const admissions=Array.isArray(raw["publishedModelAdmissions"])?raw["publishedModelAdmissions"]:[];
 const isPublished=a.verdict==="RECENT";
 const sourceContextVerified=isPublished||a.verdict==="NO_ADMISSION";
 const p={
  kind:"VETO_PUBLIC_READOUT_V1",
  requestedSymbol:symbol,
  checkedAt:a.asOf,
  source:"VETO_PUBLIC_READ_MODELS",
  sourceVerified:sourceContextVerified,
  status:isPublished?"RECENT_PUBLIC_MODEL_EVIDENCE":a.verdict,
  admissionReadiness:a.verdict,
  admissionReadinessReason:a.reason,
  admissionValidUntil:a.expiresAt,
  admissionObservationCount:a.publishedObservationCount,
  heartbeat:{
   observedAt:text(heartbeat["observedAt"],45),
   verified:heartbeat["verified"]===true&&sourceContextVerified,
  },
  marketState:{
   asOf:text(marketState["asOf"],45),
   verified:marketState["verified"]===true&&sourceContextVerified,
   label:sourceContextVerified?match(marketState["label"],["WAIT","VETO","OBSERVE","READY","NO_DATA"]):null,
   qualityScore:sourceContextVerified?number(marketState["qualityScore"]):null,
   qualityStatus:sourceContextVerified?match(marketState["qualityStatus"],["GOOD","DEGRADED"]):null,
  },
  marketSafety:{
   asOf:text(safety["asOf"],45),
   verified:safety["verified"]===true&&sourceContextVerified,
   verdict:sourceContextVerified?match(safety["verdict"],["CLEAN","CAUTION","HIGH_RISK","VETO"]):null,
   safetyScore:sourceContextVerified?number(safety["safetyScore"]):null,
   reasonCodes:sourceContextVerified?codes(safety["reasonCodes"]):[],
   reevaluateWhen:sourceContextVerified?notes(safety["reevaluateWhen"]):[],
  },
  publishedModelAdmissions:isPublished?admissions.filter(isObject)
    .filter(row=>typeof row["publishedAction"]==="string")
    .slice(0,2).map(row=>({
      direction:match(row["direction"],["long","short"]),
      publishedAction:match(row["publishedAction"],["WAIT","VETO","ENTER_LONG","ENTER_SHORT"]),
      asOf:text(row["asOf"],45),expiresAt:text(row["expiresAt"],45),
      modelVersion:text(row["modelVersion"],80),
      confidenceOfModelPct:number(row["confidenceOfModelPct"]),
      evidenceCoveragePct:number(row["evidenceCoveragePct"]),
      observedNetEdgeBps:number(row["observedNetEdgeBps"]),
      requiredEdgeBps:number(row["requiredEdgeBps"]),
      reasonCodes:codes(row["reasonCodes"]),
      reevaluateWhen:notes(row["reevaluateWhen"]),
      suppressedDirectionalAction:false,
    })):[],
  liveExchangeQuoteVerified:false,
  verifiedLiveTradeDecisionAvailable:false,
  authorizesTrade:false,
  reason:a.reason,
  disclaimer:"Source-dated PUBLIC model observation, NOT exchange price, investment advice, BUY/SELL instruction, trade permission, custody or execution.",
 };
 return p;
}
