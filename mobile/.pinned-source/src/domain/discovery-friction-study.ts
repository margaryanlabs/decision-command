import type { ResearchCase, ResearchOutcome } from "./discovery-research-scorecard.ts";

/**
 * Frozen friction stresses (gross directional price movement minus fixed assumed
 * total round-trip friction). They are NOT realized fills, actual market costs,
 * executable short/long P&L, or alpha validation.
 */
export const FRICTION_PROTOCOL = "veto-prospective-friction-v1";
export const FRICTION_TIERS_BPS = [10,25,50] as const;
export type FrictionTier = typeof FRICTION_TIERS_BPS[number];
export type FrictionCohort = "EXPLORATION_WEEK" | "VALIDATION_WEEK";
export type FrictionStressRow = {
  hypothesis_id: string;
  protocol: string;
  outcome_id?: string;
  friction_bps: number;
  gross_directional_move_pct: number;
  after_assumed_friction_pct: number;
  status: "ABOVE_ZERO" | "NOT_ABOVE_ZERO";
  cohort: FrictionCohort;
  registered_at: string;
  assessed_at?: string;
};
export type FrictionAggregate = {
  tierBps: FrictionTier;
  observed: number;
  aboveZero: number;
  notAboveZero: number;
  exploration: number;
  validation: number;
  distinctWeeks: number;
  /** Suppress numeric rates until there is a minimally inspectable sample. */
  descriptiveRate: number | null;
  medianNetPriceMovePct: number | null;
  sampleReady: boolean;
  independentlyValidated: false;
};
const DAY_MS = 24*60*60*1000;
const SAMPLE_MIN = 30;
const WEEKS_MIN = 3;
function median(values: readonly number[]):number|null {
  if (!values.length || values.some(value=>!Number.isFinite(value))) return null;
  const a=[...values].sort((x,y)=>x-y);
  const i=Math.floor(a.length/2);
  return a.length%2 ? a[i]! : (a[i-1]!+a[i]!)/2;
}
/** ISO week (Monday-based), UTC only, stable at calendar-year boundaries. */
export function isoWeekIdentity(timestamp: number):{isoYear:number;week:number;weekStart:string}|null {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return null;
  const date=new Date(timestamp);
  if (Number.isNaN(date.getTime())) return null;
  const monday = new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate()));
  const weekday=(monday.getUTCDay()+6)%7;
  monday.setUTCDate(monday.getUTCDate()-weekday);
  const thursday = new Date(monday.getTime()+3*DAY_MS);
  const jan4 = new Date(Date.UTC(thursday.getUTCFullYear(),0,4));
  const jan4Monday=(jan4.getUTCDay()+6)%7;
  jan4.setUTCDate(jan4.getUTCDate()-jan4Monday);
  const week=1+Math.round((monday.getTime()-jan4.getTime())/(7*DAY_MS));
  return { isoYear:thursday.getUTCFullYear(),week,weekStart:monday.toISOString().slice(0,10) };
}

export function aggregateFrictionStudy(
  cases:readonly ResearchCase[], outcomes:readonly ResearchOutcome[], rows:readonly FrictionStressRow[],
):FrictionAggregate[] {
  const caseById=new Map(cases.map(item=>[item.id,item]));
  const outcomeById=new Map(outcomes.map(item=>[item.hypothesis_id,item]));
  const byTier=new Map<FrictionTier,FrictionStressRow[]>(FRICTION_TIERS_BPS.map(t=>[t,[]]));
  const seen=new Set<string>();
  for(const row of rows){
    const tier=FRICTION_TIERS_BPS.find(t=>t===row.friction_bps);
    const correspondingCase=caseById.get(row.hypothesis_id);
    const outcome=outcomeById.get(row.hypothesis_id);
    const week=isoWeekIdentity(Date.parse(row.registered_at));
    const key=row.hypothesis_id+":"+row.friction_bps;
    const validResult=outcome?.status==="SUPPORTED"||outcome?.status==="NOT_SUPPORTED";
    const net=(row.gross_directional_move_pct-row.friction_bps/100);
    if(!tier || seen.has(key) || !correspondingCase || !validResult || !week ||
      correspondingCase.pattern==="HIGH_TURNOVER" ||
      (correspondingCase.pattern!=="PRICE_DISLOCATION"&&correspondingCase.pattern!=="FUNDING_PRESSURE") ||
      correspondingCase.registered_at!==row.registered_at ||
      row.protocol!==FRICTION_PROTOCOL ||
      !Number.isFinite(row.gross_directional_move_pct) ||
      !Number.isFinite(row.after_assumed_friction_pct) ||
      Math.abs(net-row.after_assumed_friction_pct)>0.0000001 ||
      row.cohort!==(week.week%2===0?"VALIDATION_WEEK":"EXPLORATION_WEEK") ||
      row.status!==(net>0?"ABOVE_ZERO":"NOT_ABOVE_ZERO")) continue;
    seen.add(key);
    byTier.get(tier)!.push(row);
  }
  return FRICTION_TIERS_BPS.map(tierBps=>{
    const cohort=byTier.get(tierBps)!;
    const distinctWeeks=new Set(cohort.map(r=>isoWeekIdentity(Date.parse(r.registered_at))!.weekStart)).size;
    const observed=cohort.length,aboveZero=cohort.filter(r=>r.status==="ABOVE_ZERO").length;
    const sampleReady=observed>=SAMPLE_MIN&&distinctWeeks>=WEEKS_MIN;
    return {
      tierBps, observed, aboveZero, notAboveZero:observed-aboveZero,
      exploration:cohort.filter(r=>r.cohort==="EXPLORATION_WEEK").length,
      validation:cohort.filter(r=>r.cohort==="VALIDATION_WEEK").length,
      distinctWeeks,
      descriptiveRate:sampleReady?aboveZero/observed:null,
      medianNetPriceMovePct:sampleReady?median(cohort.map(r=>r.after_assumed_friction_pct)):null,
      sampleReady, independentlyValidated:false,
    };
  });
}
