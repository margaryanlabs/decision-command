import {decodeV122OwnerEvidence,type V122Hypothesis} from "./veto-charts-v122-evidence-passport.ts";
const steps={"5m":300000,"15m":900000,"1h":3600000,"4h":14400000,"1d":86400000} as const;
type Finding="AWAITING_HORIZON"|"ASSESSMENT_REQUIRED"|"TRIGGER_OBSERVED"|"TRIGGER_THEN_INVALIDATION"|"INVALIDATION_FIRST"|"NO_TRIGGER"|"RANGE_HELD"|"RANGE_BROKEN"|"INSUFFICIENT_EVIDENCE";
const findings:Record<string,Finding>={TRIGGERED:"TRIGGER_OBSERVED",TRIGGERED_THEN_INVALIDATED:"TRIGGER_THEN_INVALIDATION",INVALIDATED_BEFORE_TRIGGER:"INVALIDATION_FIRST",NOT_TRIGGERED:"NO_TRIGGER",RANGE_HELD:"RANGE_HELD",RANGE_BROKEN:"RANGE_BROKEN",CENSORED:"INSUFFICIENT_EVIDENCE"};
/** Reuse the exact owner passport, not contemporary prices or inferred trades.
 * This is a deterministic post-observation interpretation, not AI inference. */
export function analyzePersonalDecision(raw:unknown,receiptId:string,asOf:number){
 const p=decodeV122OwnerEvidence(raw,receiptId);
 if(!p||!Number.isSafeInteger(asOf)||asOf<=0)return null;
 const anchor=Date.parse(p.observedCloseAt),recorded=Date.parse(p.recordedAt),horizon=anchor+steps[p.interval]*p.horizonBars;
 if(recorded>asOf||!Number.isSafeInteger(horizon))return null;
 const rows:{direction:V122Hypothesis["direction"];finding:Finding;trigger:number|null;invalidation:number|null;lower:number|null;upper:number|null;outcomeAt:string|null;evidenceIds:string[]}[]=[];
 for(const h of p.hypotheses){
  if(h.outcome&&(Date.parse(h.outcome.at)!==horizon||horizon>asOf))return null;
  const finding=h.outcome?findings[h.outcome.result]:asOf<horizon?"AWAITING_HORIZON":"ASSESSMENT_REQUIRED";
  if(!finding)return null;
  rows.push({direction:h.direction,finding,trigger:h.trigger,invalidation:h.invalidation,lower:h.lower,upper:h.upper,outcomeAt:h.outcome?.at??null,evidenceIds:h.evidenceIds});
 }
 return {receiptId:p.receiptId,symbol:p.symbol,interval:p.interval,recordedAt:p.recordedAt,anchorAt:p.observedCloseAt,horizonAt:new Date(horizon).toISOString(),asOf,rows,receiptSha256:p.receiptSha256,sourceSha256:p.sourceSha256,behaviorInferred:false as const,tradingReturnsMeasured:false as const,authorizesTrade:false as const};
}
