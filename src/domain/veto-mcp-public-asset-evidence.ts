/**
 * VETO MCP public evidence adapter.
 * Converts the EXISTING anonymous /api/veto-public-readout result into a tightly
 * allowlisted response. Never trusts upstream text/ids, never exposes credentials,
 * and never converts worker MODEL observations into trade orders or quotes.
 */
import { VETO_READOUT_SYMBOLS } from "./veto-public-readout.ts";
import { evidenceFresh, HEARTBEAT_MAX_AGE_MS, SAFETY_MAX_AGE_MS, ADMISSION_MAX_AGE_MS, timestampMs } from "./evidence-freshness.ts";
const isRecord=(value:unknown):value is Record<string,unknown>=>
  typeof value==="object"&&value!==null&&!Array.isArray(value);
const finite=(v:unknown,min:number,max:number):v is number=>
  typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;
const str=(v:unknown,max=90):string|null=>
  typeof v==="string" && v.length>0 ? v.slice(0,max):null;
const ACTIONS=["WAIT","VETO","ENTER_LONG","ENTER_SHORT"] as const;
const VERDICTS=["CLEAN","CAUTION","HIGH_RISK","VETO"] as const;
const MARKET_STATES=["WAIT","VETO","OBSERVE","READY"] as const;
const iso=(v:unknown):string|null=>typeof v==="string"&&timestampMs(v)!==null?v:null;
const safeCodes=(raw:unknown):string[]=>Array.isArray(raw)?
  raw.filter((x):x is string=>typeof x==="string"&&/^[A-Z0-9_-]{2,70}$/.test(x)).slice(0,6):[];
export function projectVetoPublicAssetEvidence(symbol:string,packet:unknown,nowMs=Date.now()){
  if(!VETO_READOUT_SYMBOLS.includes(symbol)||!isRecord(packet)||!Number.isFinite(nowMs)||nowMs<=0||
     packet["kind"]!=="VETO_PUBLIC_READOUT_V1"||
     packet["requestedSymbol"]!==symbol||packet["source"]!=="VETO_PUBLIC_READ_MODELS"||
     packet["authorizesTrade"]!==false||packet["liveExchangeQuoteVerified"]!==false||
     packet["verifiedLiveTradeDecisionAvailable"]!==false)return null;
  const checkedAt=iso(packet["checkedAt"]);
  if(!checkedAt || Math.abs(nowMs-Date.parse(checkedAt))>30_000)return null;
  const hb=isRecord(packet["heartbeat"])?packet["heartbeat"]:{};
  const state=isRecord(packet["marketState"])?packet["marketState"]:{};
  const safety=isRecord(packet["marketSafety"])?packet["marketSafety"]:{};
  const hbAt=iso(hb["observedAt"]);
  const stateAt=iso(state["asOf"]);
  const safetyAt=iso(safety["asOf"]);
  const hbGood=hb["verified"]===true&&evidenceFresh(hbAt,nowMs,HEARTBEAT_MAX_AGE_MS);
  const stateLabel=str(state["label"],16);
  const stateGood=hbGood&&state["verified"]===true&&
    evidenceFresh(stateAt,nowMs,SAFETY_MAX_AGE_MS)&&
    stateLabel!==null&&(MARKET_STATES as readonly string[]).includes(stateLabel)&&
    finite(state["qualityScore"],0,100);
  const verdict=str(safety["verdict"],16);
  const safetyGood=stateGood&&safety["verified"]===true&&
    evidenceFresh(safetyAt,nowMs,SAFETY_MAX_AGE_MS)&&
    verdict!==null&&(VERDICTS as readonly string[]).includes(verdict)&&
    finite(safety["safetyScore"],0,100);
  const sourceVerified=Boolean(packet["sourceVerified"]===true&&safetyGood);
  const raw=packet["publishedModelAdmissions"];
  const entries=sourceVerified&&Array.isArray(raw)&&raw.length<=4?raw:[];
  const observations=entries.filter(isRecord).map(row=>{
    const direction=row["direction"];
    const action=str(row["publishedAction"],16);
    const asOf=iso(row["asOf"]);
    const expiresAt=iso(row["expiresAt"]);
    const validDirection=direction==="long"||direction==="short";
    const actionPermitted=action!==null&&(ACTIONS as readonly string[]).includes(action)&&
      (!action.startsWith("ENTER")||(action==="ENTER_LONG"&&direction==="long")||
        (action==="ENTER_SHORT"&&direction==="short"));
    if(!validDirection||!actionPermitted||!evidenceFresh(asOf,nowMs,ADMISSION_MAX_AGE_MS,expiresAt)||
       !finite(row["confidenceOfModelPct"],0,100)||!finite(row["evidenceCoveragePct"],0,100))return null;
    return {
      direction,publishedModelAction:action,asOf,expiresAt,
      modelVersion:str(row["modelVersion"],80),
      modelConfidencePct:row["confidenceOfModelPct"],
      evidenceCoveragePct:row["evidenceCoveragePct"],
      reasonCodes:safeCodes(row["reasonCodes"]),
      authorizesTrade:false,
    };
  }).filter((x):x is NonNullable<typeof x>=>x!==null).slice(0,2);
  return {
    kind:"VETO_MCP_PUBLIC_ASSET_EVIDENCE_V1",
    requestedSymbol:symbol,
    fetchedAt:new Date(nowMs).toISOString(),
    upstreamCheckedAt:checkedAt,
    source:"VETO_PUBLIC_READ_MODELS",
    sourceVerified,
    status:sourceVerified?"RECENT_PUBLIC_MODEL_EVIDENCE":"INSUFFICIENT_VERIFIED_EVIDENCE",
    heartbeat:{asOf:hbAt,verified:hbGood},
    marketState:{asOf:stateAt,verified:Boolean(stateGood),label:stateGood?stateLabel:null,qualityScore:stateGood?state["qualityScore"]:null},
    marketSafety:{asOf:safetyAt,verified:Boolean(sourceVerified),verdict:sourceVerified?verdict:null,safetyScore:sourceVerified?safety["safetyScore"]:null},
    publishedModelObservations:observations,
    modelObservationsAreTradingAdvice:false,
    isLiveExchangePrice:false,isOrderAdmission:false,authorizesTrade:false,
    reason:sourceVerified?"PUBLIC_MODEL_OBSERVATION_ONLY":
      !hbGood?"WORKER_HEARTBEAT_UNVERIFIED":
      !stateGood?"MARKET_STATE_UNVERIFIED":"MARKET_SAFETY_UNVERIFIED",
    disclaimer:"This is source-dated PUBLIC VETO worker/model evidence, not a tick price, BUY/SELL recommendation, probability of profit or permission to trade.",
  };
}
