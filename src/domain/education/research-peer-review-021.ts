/**
 * VETO 021 / Research Peer Review Engine: INTERNAL, automated methodology gate.
 *
 * This is NOT independent human peer review, statistical proof or trading
 * authority. Only operator-published read-only observations may be inspected.
 * Every test is deterministically linked to a published measurable fact,
 * otherwise it is explicitly BLOCKED / NOT_RUN (never "PASS" by assumption).
 */
import {
  assessResearchMonitor,
  type ResearchHealthReport,
} from "./research-monitor-020.ts";
import {h017Review,type H017Report} from "./h017-public.ts";

export type ReviewVerdict="INTERNALLY_CONSISTENT"|"ISSUES_FOUND"|"NOT_ASSESSABLE";
export type ReviewDisposition="PASS_INTERNAL"|"WARNING"|"BLOCKED"|"NOT_RUN";
export type ResearchGateId=
 "SOURCE_RECORDS"|"SOURCE_FRESHNESS"|"SOURCE_PROVENANCE"|"ACCOUNT_RECONCILIATION"|
 "PREREGISTRATION"|"PROSPECTIVE_SAMPLE"|"MISSINGNESS"|"STATISTICAL_DESIGN"|
 "MULTIPLE_TESTING"|"REPLICATION"|"EXECUTION_REALITY";
export type ResearchReviewGate={
  id:ResearchGateId;
  disposition:ReviewDisposition;
  evidence:string;
  measuredValue:number|null;
  expectedMin:number|null;
  source:"FORWARD_MONITOR_020"|"H017_PUBLIC_PROJECTION"|"METHOD_GOVERNANCE_021";
};
export type ResearchPeerReviewReport={
  protocol:"veto-research-peer-review-021";
  reviewClass:"AUTOMATED_INTERNAL_METHODOLOGY_REVIEW";
  researchAuthority:"NOT_VALIDATED";
  independentPeerReviewed:false;
  statisticallyValidated:false;
  liveTradingEnabled:false;
  verdict:ReviewVerdict;
  asOf:string;sourceRunKey:string|null;h017ExperimentKey:string|null;
  activeCandidateCount:3;
  controlsCount:2;
  gates:ResearchReviewGate[];
  observedSourceEvents:number|null;
  examinedSourceEvents:number|null;
  scoredH017:number|null;
  deltaH017Bps2:number|null;
  findingsCount:number;
  blockedCount:number;
  warningCount:number;
  statusCounts:Record<ReviewDisposition,number>;
  timeline:{sample:number;gapSeconds:number;modelRows:number;accountErrors:number}[];
};
const isFinite=(n:number)=>Number.isFinite(n);
const withTime=(nowMillis:number)=>new Date(nowMillis).toISOString();
export function reviewScientificEvidence(
 monitor:ResearchHealthReport|null,
 h017:H017Report|null,
 nowMillis:number,
):ResearchPeerReviewReport {
  if(!isFinite(nowMillis))throw new Error("INVALID_REVIEW_TIME");
  if(h017&&monitor&&h017.sourceRunKey!==monitor.runKey)
    throw new Error("CROSS_EXPERIMENT_REVIEW_FORBIDDEN");
  const health=monitor?assessResearchMonitor(monitor,nowMillis):null;
  const registered=h017!==null;
  const prereg=registered?h017Review(h017,nowMillis):null;
  const gates:ResearchReviewGate[]=[];
  const gate=(id:ResearchGateId,disposition:ReviewDisposition,evidence:string,
    source:ResearchReviewGate["source"],measuredValue:number|null=null,
    expectedMin:number|null=null)=>{
    gates.push({id,disposition,evidence,source,measuredValue,expectedMin});
  };

  // Internal source observation & ledger accounting are inspectable; nothing
  // here can attest to true venue provenance or original exchange quote.
  const ledgerGood=!!health&&health.wholeLedgerCountsAligned&&health.latestAccountsReconciled&&
    !health.findings.includes("LAST_SOURCE_MARK_MISMATCH");
  gate("SOURCE_RECORDS",!monitor?"NOT_RUN":ledgerGood?"PASS_INTERNAL":"BLOCKED",
    !monitor?"NO_PUBLISHED_SOURCE_RUN":
    ledgerGood?"SOURCE_COUNTS_RECONCILE":"SOURCE_OR_LEDGER_COUNTS_INCONSISTENT",
    "FORWARD_MONITOR_020",monitor?.storedObservations??null,null);
  const sourceAge=health?.sourceAgeSeconds??null;
  const clockFault=!!health&&(health.findings.includes("SOURCE_CLOCK_SKEW")||
    health.findings.includes("SAMPLING_GAPS_GT240")||
    health.findings.includes("SOURCE_IN_FUTURE"));
  const sourceFresh=!!health&&sourceAge!==null&&sourceAge>=-5&&sourceAge<=180;
  gate("SOURCE_FRESHNESS",!monitor?"NOT_RUN":
      !sourceFresh?"BLOCKED":clockFault?"WARNING":"PASS_INTERNAL",
    !monitor?"NO_PUBLISHED_SOURCE_RUN":
    !sourceFresh?"MARKET_SOURCE_STALE_OR_FUTURE":
    clockFault?"GAPS_OR_CLOCK_DISAGREEMENT":"SOURCE_CURRENT_WITHIN_DISPLAY_TOLERANCE",
    "FORWARD_MONITOR_020",sourceAge,180);
  gate("SOURCE_PROVENANCE","BLOCKED","CANONICAL_FEATURE_MARKS_NOT_INDEPENDENTLY_EXCHANGE_SIGNED",
    "METHOD_GOVERNANCE_021");
  const accountBroken=!!health&&(!health.latestAccountsReconciled||!health.wholeLedgerCountsAligned);
  gate("ACCOUNT_RECONCILIATION",!monitor?"NOT_RUN":accountBroken?"BLOCKED":"PASS_INTERNAL",
    !monitor?"NO_PUBLISHED_SOURCE_RUN":
      accountBroken?"VIRTUAL_ACCOUNT_EQUITY_INCONSISTENCY":"LATEST_120_INTERNAL_ACCOUNT_MATH_ALIGNED",
    "FORWARD_MONITOR_020",monitor?.latestAccountMismatchCount??null,0);

  gate("PREREGISTRATION",!registered?"NOT_RUN":"PASS_INTERNAL",
    !registered?"NO_PUBLIC_H017_REGISTRATION":
      "IMMUTABLE_H017_PROTOCOL_REGISTERED_BEFORE_RECORDED_FORECASTS",
    "H017_PUBLIC_PROJECTION",registered?1:0,1);
  const threshold=registered&&prereg!==null&&
    h017.scoredCount>=h017.minScoredForecasts&&
    prereg.days>=h017.minObservationDays;
  gate("PROSPECTIVE_SAMPLE",!registered?"NOT_RUN":
      threshold?"PASS_INTERNAL":"BLOCKED",
    !registered?"NO_H017_FORECAST_SEQUENCE":
      threshold?"DESCRIPTIVE_SAMPLE_FLOOR_MET_NOT_STATISTICAL_POWER":
      "INSUFFICIENT_PROSPECTIVE_SCORE_COUNT_OR_ELAPSED_DAYS",
    "H017_PUBLIC_PROJECTION",h017?.scoredCount??null,
    h017?.minScoredForecasts??null);
  const reportedMissed=h017?.missedWorkerCount??null;
  const censored=h017?.censoredCount??null;
  const unassessed=registered&&(h017.forecastCount===0||
    h017.scoredCount===0);
  gate("MISSINGNESS",!registered?"NOT_RUN":
      unassessed?"NOT_RUN":
      (reportedMissed??0)>0?"BLOCKED":
      (censored??0)>0?"WARNING":"PASS_INTERNAL",
    !registered?"NO_H017_EVIDENCE_TO_ASSESS":
      unassessed?"H017_HAS_NO_SCORED_NEW_FORECASTS":
      (reportedMissed??0)>0?"WORKER_MISSED_OUTCOMES_NOT_SCORABLE":
      (censored??0)>0?"PROSPECTIVE_GAPS_EXCLUDED_FROM_SCORES":
      "NO_REPORTED_CENSOR_EVENTS",
    "H017_PUBLIC_PROJECTION",censored,null);
  // Even 1000 one-minute returns over 7 days are *dependent* and do not
  // certify any hypothesis. No family-wise error correction or registered
  // independent temporal holdout lives in this public contract.
  gate("STATISTICAL_DESIGN","BLOCKED",
    "NO_AUTOCORRELATION_AWARE_INFERENCE_OR_POWER_ANALYSIS",
    "METHOD_GOVERNANCE_021",h017?.scoredCount??null,1000);
  gate("MULTIPLE_TESTING","BLOCKED",
    "THREE_ACTIVE_BASELINES_AND_EXPLORATORY_HYPOTHESES_REQUIRE_MULTIPLICITY_CONTROL",
    "METHOD_GOVERNANCE_021",3,null);
  gate("REPLICATION","BLOCKED","NO_EXTERNAL_OUT_OF_TIME_INDEPENDENT_REPLICATION",
    "METHOD_GOVERNANCE_021");
  gate("EXECUTION_REALITY","BLOCKED",
    "VIRTUAL_MARKS_ARE_NOT_VERIFIED_EXECUTABLE_VENUE_BID_ASK_FILLS",
    "METHOD_GOVERNANCE_021");

  const statusCounts:Record<ReviewDisposition,number>={
    PASS_INTERNAL:0,WARNING:0,BLOCKED:0,NOT_RUN:0,
  };
  for(const g of gates)statusCounts[g.disposition]++;
  const verdict:ReviewVerdict=!monitor?"NOT_ASSESSABLE":
    statusCounts.BLOCKED>0||statusCounts.WARNING>0?"ISSUES_FOUND":"INTERNALLY_CONSISTENT";
  return {
    protocol:"veto-research-peer-review-021",
    reviewClass:"AUTOMATED_INTERNAL_METHODOLOGY_REVIEW",
    researchAuthority:"NOT_VALIDATED",
    independentPeerReviewed:false,
    statisticallyValidated:false,
    liveTradingEnabled:false,
    verdict,
    asOf:withTime(nowMillis),sourceRunKey:monitor?.runKey??null,
    h017ExperimentKey:h017?.experimentKey??null,
    activeCandidateCount:3,controlsCount:2,gates,
    observedSourceEvents:monitor?.storedObservations??null,
    examinedSourceEvents:monitor?.displayedWindowCount??null,
    scoredH017:h017?.scoredCount??null,
    deltaH017Bps2:h017?.observedDeltaBps2??null,
    findingsCount:statusCounts.BLOCKED+statusCounts.WARNING,
    blockedCount:statusCounts.BLOCKED,
    warningCount:statusCounts.WARNING,
    statusCounts,
    timeline:monitor?.recentWindow.map((p,i)=>({
      sample:i+1,gapSeconds:p.gapSeconds??0,
      modelRows:p.accountPoints,accountErrors:p.accountMismatches,
    }))??[],
  };
}
