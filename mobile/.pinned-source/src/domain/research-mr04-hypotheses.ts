/**
 * MR-04 / hypothesis discovery and internal falsification
 *
 * Deterministic fixed-universe retrospective screening. Intentionally NOT
 * statistical discovery, independent prospective replication or trading alpha.
 * Comparisons use earlier and later *already-observed* halves. The later
 * half is a diagnostic holdback, NOT unseen / OOS data.
 */
import type {Mr03Report,Mr03MarketResult,Mr03Pair} from "./research-mr03-synchrony.ts";

export const MR04_PROTOCOL="veto-mr04-retrospective-hypothesis-screen-v1" as const;
export const MR04_HALF_MINUTES=30 as const;
export const MR04_MIN_WAIT_PER_HALF=3 as const;
export const MR04_PHASE_SHIFTS=[3,5,7,11,13,17,19,23] as const;
export const MR04_HYPOTHESES=[
  {id:"BTC-ETH",assets:["BTC","ETH"]},
  {id:"BTC-SOL",assets:["BTC","SOL"]},
  {id:"ETH-SOL",assets:["ETH","SOL"]},
] as const;
export type Mr04Pair=typeof MR04_HYPOTHESES[number]["id"];
export type Mr04SourceStatus="CONNECTING"|"SOURCE_INCOMPLETE"|"UNDERPOWERED"|"SCREENED";
export type Mr04AuditVerdict="NOT_ASSESSABLE"|"NO_PATTERN"|"PATTERN_DISAGREES"|"RETROSPECTIVE_CONSISTENCY";
export type Mr04Half={
  observedOverlap:number;
  shiftedMean:number;
  shiftedMin:number;
  shiftedMax:number;
  excess:number;
  activeMinutesA:number;
  activeMinutesB:number;
};
export type Mr04Hypothesis={
  pair:Mr04Pair;
  question:string;
  direction:"CO_ARRIVAL"|"DISJOINT_ARRIVAL"|"NO_DIRECTION";
  status:Mr04AuditVerdict;
  discovery:Mr04Half|null;
  diagnostic:Mr04Half|null;
  discoveryScore:number|null;
  rank:number|null;
  candidateSelectedUsing:"FIRST_30_MINUTES_ONLY";
  verification:"NOT_INDEPENDENT_OR_PROSPECTIVE";
  actionable:false;canTrade:false;
};
export type Mr04Report={
  protocol:typeof MR04_PROTOCOL;
  status:Mr04SourceStatus;
  originProtocol:"veto-mr03-wait-entry-phase-control-v1";
  observedWindowStart:number|null;observedWindowEnd:number|null;
  hasSourceCoverage:boolean;sourceAuthenticated:false;
  preregisteredBeforeObservation:false;
  independentHoldout:false;replicated:false;
  statisticallyValidated:false;validatedAlpha:false;
  tradingEnabled:false;paperTradingConnected:false;canPromote:false;
  phaseOffsets:readonly number[];
  screenedHypotheses:3;testedComparisons:3;
  candidates:Mr04Hypothesis[];
  flags:readonly string[];
};
const base=(pair:Mr04Pair):Mr04Hypothesis=>({
  pair,question:`Do ${pair.replace("-"," & ")} WAIT arrivals co-occur beyond frozen time-shift controls?`,
  direction:"NO_DIRECTION",status:"NOT_ASSESSABLE",
  discovery:null,diagnostic:null,discoveryScore:null,rank:null,
  candidateSelectedUsing:"FIRST_30_MINUTES_ONLY",
  verification:"NOT_INDEPENDENT_OR_PROSPECTIVE",
  actionable:false,canTrade:false,
});
const empty=(status:Mr04SourceStatus,flags:readonly string[]):Mr04Report=>({
  protocol:MR04_PROTOCOL,status,originProtocol:"veto-mr03-wait-entry-phase-control-v1",
  observedWindowStart:null,observedWindowEnd:null,hasSourceCoverage:false,
  sourceAuthenticated:false,preregisteredBeforeObservation:false,
  independentHoldout:false,replicated:false,statisticallyValidated:false,
  validatedAlpha:false,tradingEnabled:false,paperTradingConnected:false,canPromote:false,
  phaseOffsets:[...MR04_PHASE_SHIFTS],
  screenedHypotheses:3,testedComparisons:3,
  candidates:MR04_HYPOTHESES.map(c=>base(c.id)),flags,
});
const mean=(values:readonly number[])=>values.reduce((sum,n)=>sum+n,0)/values.length;
const round=(v:number)=>Math.round(v*100)/100;
const overlap=(a:readonly number[],b:readonly number[],shift:number)=>{
  let count=0;
  for(let i=0;i<MR04_HALF_MINUTES;i++)
    if(a[i]===1&&b[(i+shift)%MR04_HALF_MINUTES]===1)count++;
  return count;
};
function getHalf(a:readonly number[],b:readonly number[],offset:number):Mr04Half {
  const aa=a.slice(offset,offset+MR04_HALF_MINUTES);
  const bb=b.slice(offset,offset+MR04_HALF_MINUTES);
  const actual=overlap(aa,bb,0);
  const controls=MR04_PHASE_SHIFTS.map(shift=>overlap(aa,bb,shift));
  const shiftedMean=round(mean(controls));
  return {
    observedOverlap:actual,
    shiftedMean,shiftedMin:Math.min(...controls),shiftedMax:Math.max(...controls),
    excess:round(actual-shiftedMean),
    activeMinutesA:aa.reduce((sum,n)=>sum+n,0),
    activeMinutesB:bb.reduce((sum,n)=>sum+n,0),
  };
}
export function screenMr04Hypotheses(mr03:Mr03Report):Mr04Report {
  if(mr03.status==="CONNECTING")return empty("CONNECTING",["CLIENT_EVIDENCE_CLOCK_NOT_READY"]);
  if(mr03.protocol!=="veto-mr03-wait-entry-phase-control-v1"||
      mr03.status!=="EXPLORATORY"||!mr03.sourceComplete||
      !Number.isSafeInteger(mr03.windowStart)||!Number.isSafeInteger(mr03.windowEnd)||
      (mr03.windowEnd??0)-(mr03.windowStart??0)!==60*60_000||
      mr03.markets.length!==3||
      new Set(mr03.markets.map(x=>x.symbol)).size!==3)
    return empty("SOURCE_INCOMPLETE",["FRESH_COMPLETE_THREE_MARKET_SOURCE_REQUIRED"]);
  const sources=new Map<string,number[]>();
  for(const {symbol,minuteCells} of mr03.markets){
    if(!["BTC","ETH","SOL"].includes(symbol)||minuteCells.length!==60||
      minuteCells.some(cell=>cell!==0&&cell!==1))
      return empty("SOURCE_INCOMPLETE",["MISSING_OR_INVALID_EVENT_CELL"]);
    sources.set(symbol,minuteCells as number[]);
  }
  const raw=MR04_HYPOTHESES.map(({id,assets}):Mr04Hypothesis=>{
    const [a,b]=assets;
    const first=getHalf(sources.get(a)!,sources.get(b)!,0);
    const second=getHalf(sources.get(a)!,sources.get(b)!,30);
    const sufficient=[first,second].every(x=>
      x.activeMinutesA>=MR04_MIN_WAIT_PER_HALF&&x.activeMinutesB>=MR04_MIN_WAIT_PER_HALF);
    if(!sufficient)return {...base(id),status:"NOT_ASSESSABLE",discovery:first,diagnostic:second};
    const direction=first.excess>0?"CO_ARRIVAL":first.excess<0?"DISJOINT_ARRIVAL":"NO_DIRECTION";
    const agrees=direction==="CO_ARRIVAL"?second.excess>0:
      direction==="DISJOINT_ARRIVAL"?second.excess<0:false;
    const status=direction==="NO_DIRECTION"?"NO_PATTERN":
      agrees?"RETROSPECTIVE_CONSISTENCY":"PATTERN_DISAGREES";
    return {...base(id),direction,status,discovery:first,diagnostic:second,
      discoveryScore:Math.abs(first.excess)};
  });
  // Freeze ranking on the FIRST observed half only. Display order should not
  // leak second-half outcomes into discovery selection.
  const rankable=raw.filter(x=>x.discoveryScore!==null).sort((a,b)=>
    (b.discoveryScore??0)-(a.discoveryScore??0)||a.pair.localeCompare(b.pair));
  rankable.forEach((x,index)=>{x.rank=index+1;});
  const any=rankable.length>0;
  return {
    ...empty(any?"SCREENED":"UNDERPOWERED",any?
      ["RETROSPECTIVE_ONLY","MULTIPLE_COMPARISONS_UNCORRECTED",
       "SHARED_SOURCE_DEPENDENCE","NOT_INDEPENDENT_PROSPECTIVE_CONFIRMATION"]:
      ["LOW_EVENT_FREQUENCY_PER_HALF","NOT_INDEPENDENT_PROSPECTIVE_CONFIRMATION"]),
    observedWindowStart:mr03.windowStart,observedWindowEnd:mr03.windowEnd,
    hasSourceCoverage:true,candidates:raw,
  };
}
/**
 * Export is intentionally research-only and local. No hash claim: client
 * storage/export cannot independently attest to past preregistration.
 */
export function exportMr04Evidence(mr03:Mr03Report,report:Mr04Report){
  if(report.protocol!==MR04_PROTOCOL||report.canPromote||
      report.validatedAlpha||report.tradingEnabled||
      report.independentHoldout||report.statisticallyValidated)
    throw Error("INVALID_MR04_RESEARCH_AUTHORITY");
  return {
    ...report,
    experimentClass:"POST_HOC_CANDIDATE_GENERATION",
    sourceIntegrity:"PUBLIC_RLS_JOURNAL_NOT_EXCHANGE_ATTESTED",
    sourceProof:"DATA_LABELS_AND_LOCAL_EXPORT_ONLY",
    futureStudyRequired:true,
    independentRegistrationVerified:false,
    primaryEvent:"STATE_CHANGE_TO_WAIT_PER_COMPLETE_UTC_MINUTE",
    sourceMinuteCells:mr03.markets.map(m=>({
      symbol:m.symbol,minuteCells:m.minuteCells,
      observedWaitEntryMinutes:m.waitEntryMinutes,
    })),
    originalMr03Protocol:mr03.protocol,
    previewMr03Pairs:mr03.pairResults,
  };
}
