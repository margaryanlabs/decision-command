/**
 * VETO Research H017 / transition source attribution.
 * Source: public veto_live_decision_history, DECISION_CHANGED only.
 * This is descriptive software telemetry, NOT market returns, avoided losses,
 * market-wide probabilities or evidence that the underlying safety gate erred.
 */
import { cleanHistoricalCohort, type HistoricalRawEvent, type HistoricalEvent } from "./historical-decision-stability.ts";

export const ATTRIBUTION_LIMIT = 200;
export type AttributionRawEvent = HistoricalRawEvent & {
  market_state?: unknown;
  safety_verdict?: unknown;
};
export type AttributionCause = "SAFETY_BLOCK" | "STATE_VETO" | "MISSING_MARKET_DATA" | "ADMISSION_OR_OTHER" | "UNCLASSIFIED";
export type RestoreCause = "WAIT_MARKET" | "OBSERVE_MARKET" | "READY_ADMISSION" | "OTHER";
export type TransitionWithContext = HistoricalEvent & {
  marketState: string | null;
  effectiveSafetyVerdict: string | null;
  startCause: AttributionCause | null;
  restoreCause: RestoreCause | null;
  // This is a policy-derived verdict published by the proof ledger; the raw
  // safety feed's verdict cannot be inferred from this projected field.
  waitWithEffectiveVeto: boolean;
};
export type AttributedEpisode = {
  start: TransitionWithContext;
  restore: TransitionWithContext;
  durationSec: number;
};
export type AttributionGroup = { code: AttributionCause; count: number };
export type RestoreGroup = { code: RestoreCause; count: number };
export type HistoricalAttributionStudy = {
  sample: { accepted: number; cap: number; first: string | null; last: string | null; truncated: boolean; invalid: number; duplicates: number };
  vetoStarts: number;
  waitsFromVeto: number;
  pairs: number;
  unpairedStarts: number;
  shortPairs: number;
  policyDerivedWaits: number;
  policyDerivedWaitsAmongRestores: number;
  categories: AttributionGroup[];
  restoreCategories: RestoreGroup[];
  recentPairs: AttributedEpisode[];
  latestChanges: TransitionWithContext[];
};

const CODE_ALLOW = /^(?:READY|WAIT|OBSERVE|NO_DATA|VETO|CLEAN|CAUTION|HIGH_RISK)$/;
function safeCode(raw:unknown):string|null{
  return typeof raw==="string"&&CODE_ALLOW.test(raw)?raw:null;
}
export function classifyStart(reason:string):AttributionCause {
  if(reason==="MARKET_SAFETY_BLOCK")return "SAFETY_BLOCK";
  if(reason==="MARKET_STATE_NO_DATA")return "MISSING_MARKET_DATA";
  if(reason==="MARKET_STATE_VETO")return "STATE_VETO";
  if(reason==="UNCLASSIFIED")return "UNCLASSIFIED";
  return "ADMISSION_OR_OTHER";
}
export function classifyRestore(reason:string,marketState:string|null):RestoreCause {
  if(reason==="MARKET_STATE_WAIT"||marketState==="WAIT")return "WAIT_MARKET";
  if(reason==="MARKET_STATE_OBSERVE"||marketState==="OBSERVE")return "OBSERVE_MARKET";
  if(marketState==="READY")return "READY_ADMISSION";
  return "OTHER";
}
export function studyHistoricalAttribution(
  raw:readonly AttributionRawEvent[],symbol:string,now=Date.now(),
):HistoricalAttributionStudy {
  const capped=raw.slice(0,ATTRIBUTION_LIMIT);
  const {cohort,events}=cleanHistoricalCohort(capped,symbol,ATTRIBUTION_LIMIT,now);
  const sourceBySlug=new Map<string,AttributionRawEvent>();
  for(const item of capped){
    if(typeof item.proof_slug==="string"&&!sourceBySlug.has(item.proof_slug))
      sourceBySlug.set(item.proof_slug,item);
  }
  const changes:TransitionWithContext[]=events.filter(e=>e.kind==="DECISION_CHANGED").map(e=>{
    const original=sourceBySlug.get(e.slug);
    const marketState=safeCode(original?.market_state);
    const effectiveSafetyVerdict=safeCode(original?.safety_verdict);
    const waitWithEffectiveVeto=e.decision==="WAIT"&&effectiveSafetyVerdict==="VETO";
    return {
      ...e,marketState,effectiveSafetyVerdict,waitWithEffectiveVeto,
      startCause:e.previousDecision==="WAIT"&&e.decision==="VETO"?classifyStart(e.reason):null,
      restoreCause:e.previousDecision==="VETO"&&e.decision==="WAIT"?classifyRestore(e.reason,marketState):null,
    };
  });
  const starts=changes.filter(e=>e.startCause!==null);
  const restores=changes.filter(e=>e.restoreCause!==null);
  const used=new Set<string>();
  const pairs:AttributedEpisode[]=[];
  let unpairedStarts=0;
  // Pair only adjacent canonical DECISION_CHANGED events. Do not link across
  // unexplained or missing transitions (even when their label looks compatible).
  for(let i=0;i<changes.length;i++){
    const start=changes[i]!;
    if(start.startCause===null)continue;
    const restore=changes[i+1];
    if(!restore||restore.restoreCause===null||restore.atMs<=start.atMs||used.has(restore.slug)){
      unpairedStarts++;
      continue;
    }
    used.add(restore.slug);
    pairs.push({start,restore,durationSec:(restore.atMs-start.atMs)/1000});
  }
  const categories:AttributionGroup[]=(["SAFETY_BLOCK","STATE_VETO","MISSING_MARKET_DATA","ADMISSION_OR_OTHER","UNCLASSIFIED"] as AttributionCause[])
    .map(code=>({code,count:starts.filter(e=>e.startCause===code).length}));
  const restoreCategories:RestoreGroup[]=(["WAIT_MARKET","OBSERVE_MARKET","READY_ADMISSION","OTHER"] as RestoreCause[])
    .map(code=>({code,count:restores.filter(e=>e.restoreCause===code).length}));
  return {
    sample:{accepted:changes.length,cap:ATTRIBUTION_LIMIT,first:cohort.first,last:cohort.last,
      truncated:raw.length>=ATTRIBUTION_LIMIT,invalid:cohort.invalid,duplicates:cohort.duplicate},
    vetoStarts:starts.length,waitsFromVeto:restores.length,pairs:pairs.length,
    unpairedStarts,shortPairs:pairs.filter(x=>x.durationSec<=120).length,
    policyDerivedWaits:changes.filter(x=>x.waitWithEffectiveVeto).length,
    policyDerivedWaitsAmongRestores:restores.filter(x=>x.waitWithEffectiveVeto).length,
    categories,restoreCategories,
    recentPairs:pairs.slice(-8).reverse(),latestChanges:changes.slice(-12).reverse(),
  };
}
export function attributionReceipt(study:HistoricalAttributionStudy,symbol:string,generatedAt=new Date().toISOString()){
  const {recentPairs,latestChanges,...aggregates}=study;
  return {
    schema:"veto-h017-transition-source-attribution-v1",
    symbol,generatedAt,
    source:"public.veto_live_decision_history",
    method:{
      query:"event_kind=DECISION_CHANGED; symbol=selected asset; order=observed_at DESC; limit=200",
      sampling:"last 200 events only; NOT representative of full history",
      episode:"adjacent WAIT→VETO followed by VETO→WAIT; do not impute missing records",
      reportedSafety:"effective policy verdict, may be derived from market_state rather than the raw safety-feed verdict",
      results:"software state-transition diagnostics only; not price performance or avoided-loss probability",
    },
    aggregates,
    limitations:[
      "Unpaired starts at the sample end are right-censored; boundary pairs can also be missing.",
      "Source reason codes are reported operational explanations, not causal proof.",
      "Decision journal has no independently validated price/fee/execution counterfactual.",
      "Safety verdict field reflects effective policy, not necessarily raw safety provider state.",
    ],
  };
}
