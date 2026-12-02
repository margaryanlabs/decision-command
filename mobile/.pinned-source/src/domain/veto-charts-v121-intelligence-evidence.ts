/**
 * VETO Charts V121 / first Intelligence Evidence Bridge (PUBLIC READ MODEL).
 *
 * Strict, read-only client projection from the EXISTING same-origin
 * /api/veto-public-readout route. Never an institutional-private decision,
 * exchange quote, independent attestation or trade recommendation.
 *
 * Do not reuse this projection for paper/live order admission.
 */
import {VETO_READOUT_SYMBOLS} from "./veto-public-readout.ts";
import {evidenceFresh, finiteRange, HEARTBEAT_MAX_AGE_MS,
  SAFETY_MAX_AGE_MS, timestampMs} from "./evidence-freshness.ts";

export const VETO_CHART_INTELLIGENCE_BRIDGE_VERSION="veto-charts-public-evidence-bridge/1.0" as const;
type BridgeReason="READY_TO_INSPECT"|"UNSUPPORTED_SYMBOL"|"RESPONSE_INVALID"|
 "SOURCE_UNVERIFIED"|"STALE_EVIDENCE"|"MARKET_DATA_CONFLICT";
type BridgeState="OBSERVED_PUBLIC_MODEL"|"WITHHELD";
export type VetoChartPublicEvidenceBridge={
 version:typeof VETO_CHART_INTELLIGENCE_BRIDGE_VERSION;
 state:BridgeState;reason:BridgeReason;
 requestedSymbol:string;
 modelReadout:"VETO_PUBLIC_READOUT_V1";
 marketState:"READY"|"WAIT"|"VETO"|"OBSERVE"|null;
 marketSafety:"CLEAN"|"CAUTION"|"HIGH_RISK"|"VETO"|null;
 qualityStatus:"GOOD"|"DEGRADED"|null;
 qualityScore:number|null;
 safetyScore:number|null;
 checkedAt:string|null;
 marketObservedAt:string|null;
 safetyObservedAt:string|null;
 safetyReasonCodes:string[];
 reevaluateWhen:string[];
 publicModelEvidenceOnly:true;
 verifiedLiveTradeDecisionAvailable:false;
 independentProof:false;
 authorizesTrade:false;
 };
const object=(v:unknown):v is Record<string,unknown>=>
  !!v&&typeof v==="object"&&!Array.isArray(v);
const allowedStates=["READY","WAIT","VETO","OBSERVE"] as const;
const allowedSafety=["CLEAN","CAUTION","HIGH_RISK","VETO"] as const;
const withheld=(symbol:string,reason:BridgeReason):VetoChartPublicEvidenceBridge=>({
 version:VETO_CHART_INTELLIGENCE_BRIDGE_VERSION,state:"WITHHELD",reason,
 requestedSymbol:symbol,modelReadout:"VETO_PUBLIC_READOUT_V1",
 marketState:null,marketSafety:null,qualityStatus:null,qualityScore:null,safetyScore:null,
 checkedAt:null,marketObservedAt:null,safetyObservedAt:null,
 safetyReasonCodes:[],reevaluateWhen:[],
 publicModelEvidenceOnly:true,verifiedLiveTradeDecisionAvailable:false,
 independentProof:false,authorizesTrade:false,
});
const safetyCodes=(v:unknown):v is string[]=>Array.isArray(v)&&v.length<=6&&
 v.every(s=>typeof s==="string"&&/^[A-Z0-9_-]{2,70}$/.test(s));
const publicNotes=(v:unknown):v is string[]=>Array.isArray(v)&&v.length<=5&&
 v.every(s=>typeof s==="string"&&s.length>0&&s.length<=180&&
  !/[<>\u0000-\u001f]/.test(s));
const permitted=<T extends string>(x:unknown,allowed:readonly T[]):x is T=>
 typeof x==="string"&&allowed.includes(x as T);

export const isVetoPublicBridgeSymbol=(value:unknown):value is string=>
 typeof value==="string"&&VETO_READOUT_SYMBOLS.includes(value);

/**
 * Fail-closed parsing: raw HTTP data stays untrusted even when it came
 * from our own existing public API. All time gates are evaluated again
 * at the client clock and the exact requested symbol must match.
 *
 * Published model admissions are intentionally NOT propagated to Charts.
 */
export function parseVetoChartsIntelligenceEvidence(
 raw:unknown,requestedSymbol:string,nowMs=Date.now(),
):VetoChartPublicEvidenceBridge{
 if(!isVetoPublicBridgeSymbol(requestedSymbol))
  return withheld(requestedSymbol,"UNSUPPORTED_SYMBOL");
 if(!object(raw)||raw["kind"]!=="VETO_PUBLIC_READOUT_V1"||
   raw["requestedSymbol"]!==requestedSymbol||
   raw["authorizesTrade"]!==false||
   raw["liveExchangeQuoteVerified"]!==false||
   raw["verifiedLiveTradeDecisionAvailable"]!==false||
   !Number.isFinite(nowMs)||nowMs<=0)
  return withheld(requestedSymbol,"RESPONSE_INVALID");
 if(raw["sourceVerified"]!==true||
   raw["source"]!=="VETO_PUBLIC_READ_MODELS"||
   raw["status"]!=="RECENT_PUBLIC_MODEL_EVIDENCE")
  return withheld(requestedSymbol,"SOURCE_UNVERIFIED");
 const h=raw["heartbeat"],s=raw["marketState"],r=raw["marketSafety"];
 if(!object(h)||!object(s)||!object(r)||
  h["verified"]!==true||s["verified"]!==true||r["verified"]!==true||
  !permitted(s["label"],allowedStates)||!permitted(r["verdict"],allowedSafety)||
  (s["qualityStatus"]!=="GOOD"&&s["qualityStatus"]!=="DEGRADED")||
  !finiteRange(s["qualityScore"],0,100)||!finiteRange(r["safetyScore"],0,100)||
  !safetyCodes(r["reasonCodes"])||!publicNotes(r["reevaluateWhen"])||
  !Array.isArray(raw["publishedModelAdmissions"])||
  raw["publishedModelAdmissions"].length>2)
  return withheld(requestedSymbol,"MARKET_DATA_CONFLICT");
 const checked=timestampMs(raw["checkedAt"]);
 if(checked===null||checked>nowMs+1000||nowMs-checked>20_000||
  !evidenceFresh(h["observedAt"],nowMs,HEARTBEAT_MAX_AGE_MS)||
  !evidenceFresh(s["asOf"],nowMs,SAFETY_MAX_AGE_MS)||
  !evidenceFresh(r["asOf"],nowMs,SAFETY_MAX_AGE_MS))
  return withheld(requestedSymbol,"STALE_EVIDENCE");
 // Prevent future-dated market observations relative to the server readout.
 const marketAt=timestampMs(s["asOf"]),safetyAt=timestampMs(r["asOf"]);
 if(marketAt===null||safetyAt===null||marketAt>checked+1000||safetyAt>checked+1000)
  return withheld(requestedSymbol,"MARKET_DATA_CONFLICT");
 return {
  version:VETO_CHART_INTELLIGENCE_BRIDGE_VERSION,
  state:"OBSERVED_PUBLIC_MODEL",reason:"READY_TO_INSPECT",
  requestedSymbol,modelReadout:"VETO_PUBLIC_READOUT_V1",
  marketState:s["label"],marketSafety:r["verdict"],
  qualityStatus:s["qualityStatus"],
  qualityScore:s["qualityScore"],safetyScore:r["safetyScore"],
  checkedAt:raw["checkedAt"] as string,
  marketObservedAt:s["asOf"] as string,
  safetyObservedAt:r["asOf"] as string,
  safetyReasonCodes:[...r["reasonCodes"]],
  reevaluateWhen:[...r["reevaluateWhen"]],
  publicModelEvidenceOnly:true,verifiedLiveTradeDecisionAvailable:false,
  independentProof:false,authorizesTrade:false,
 };
}
