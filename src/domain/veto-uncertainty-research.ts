import {reconcileFinancialReasoning} from "./veto-reasoning-research.ts";
import type {FinancialContextV1} from "./veto-financial-context";
import type {WorldModel} from "./veto-financial-world";

/** Deterministic evidence sufficiency, not a probability estimator.
 * Calls existing reconciliation rather than trusting a supplied confidence
 * score or reimplementing market reasoning. Trusted server context only.
 */
type Issue="MISSING_CONTEXT"|"STALE_CONTEXT"|"REASONING_UNAVAILABLE"|"DIRECTION_DISAGREEMENT"|"SINGLE_DIRECTIONAL_SOURCE"|"PEER_CONTEXT_INCOMPLETE"|"PEER_CORRELATION_UNDEFINED"|"WORLD_CONTEXT_PARTIAL"|"UNCALIBRATED";
type Assessment={version:"financial-uncertainty-v1";state:"UNAVAILABLE"|"DESCRIPTIVE_CONFLICT"|"DESCRIPTIVE_ONLY";instrumentId:string|null;cutoffMs:number|null;
 receiptId:string|null;issues:Issue[];missingForPrediction:readonly string[];independentDirectionalSources:0|1;
 contextPeerCount:number;probability:null;confidenceScore:null;expectedValue:null;decision:"WAIT";authorizesTrade:false};
const missing=["VALIDATED_EDGE","CALIBRATED_PROBABILITY","EXECUTION_COSTS","RISK_MANDATE","CAUSAL_EVIDENCE"] as const;
export function assessFinancialUncertainty(context:FinancialContextV1,world:WorldModel,reply:unknown,cross:unknown=null):Assessment{
 const r=reconcileFinancialReasoning(context,world,reply,cross);
 const issues:Issue[]=[];
 const base:Assessment={version:"financial-uncertainty-v1",state:"UNAVAILABLE",instrumentId:r.instrumentId,cutoffMs:r.cutoffMs,
  receiptId:null,issues,missingForPrediction:[...missing],independentDirectionalSources:0,contextPeerCount:0,
  probability:null,confidenceScore:null,expectedValue:null,decision:"WAIT",authorizesTrade:false};
 if(context?.dataState==="STALE")issues.push("STALE_CONTEXT");
 else if(context?.dataState!=="OBSERVED")issues.push("MISSING_CONTEXT");
 if(r.state!=="DESCRIPTIVE_ONLY"){
  issues.push("REASONING_UNAVAILABLE","UNCALIBRATED");return base;
 }
 if(r.contradictions.length)issues.push("DIRECTION_DISAGREEMENT");
 issues.push("SINGLE_DIRECTIONAL_SOURCE");
 if(r.supplemental.length<2)issues.push("PEER_CONTEXT_INCOMPLETE");
 if(r.supplemental.some(l=>l.windows.some(w=>w.correlation===null)))issues.push("PEER_CORRELATION_UNDEFINED");
 if(world.state!=="READY")issues.push("WORLD_CONTEXT_PARTIAL");
 issues.push("UNCALIBRATED");
 return {...base,state:r.contradictions.length?"DESCRIPTIVE_CONFLICT":"DESCRIPTIVE_ONLY",receiptId:r.receiptId,
  independentDirectionalSources:1,contextPeerCount:r.supplemental.length};
}
