/**
 * VETO Paper / CONTROLLED STRATEGY TRIALS
 * Read-only experimental plan. Actual enrollment requires a named, owner-scoped
 * explicit confirmation and the existing server RPC risk/cap checks.
 * Never changes, resets or stops another running paper experiment.
 */
import type {PaperArenaRun} from "./paper-strategy-comparison.ts";

export const PAPER_TRIAL_STRATEGIES=["MOMENTUM","MEAN_REVERSION","BREAKOUT"] as const;
export type PaperTrialStrategy=typeof PAPER_TRIAL_STRATEGIES[number];
export type PaperTrialStatus="BASELINE"|"RUNNING"|"AVAILABLE"|"RESUME"|
  "HALTED"|"MAX_ACTIVE"|"NO_FRESH_BASELINE"|"NO_BASELINE"|"MISMATCHED_CAPITAL";
export type PaperTrialPlan={
  symbol:string;strategy:PaperTrialStrategy;initial:number;
  status:PaperTrialStatus;runId:string|null;allowed:boolean;
};
export type PaperTrialMatrix={
  baselineId:string|null;symbol:string|null;initial:number|null;
  activeCount:number;maxActive:3;plans:PaperTrialPlan[];
};
const validInitial=(n:number)=>[100,1000,10000,100000,1000000].includes(n);

/** No fabricated multi-account access; only owner-scoped dashboard rows. */
export function planPaperTrials(
  runs:readonly PaperArenaRun[],selectedId:string,now:number,
):PaperTrialMatrix {
  const activeCount=runs.filter(r=>r.status==="RUNNING").length;
  const baseline=runs.find(r=>r.id===selectedId)??runs[0]??null;
  if(!baseline||!validInitial(baseline.initial)||
     !Number.isFinite(now)||!PAPER_TRIAL_STRATEGIES.includes(baseline.strategy as PaperTrialStrategy)){
    return {baselineId:null,symbol:null,initial:null,activeCount,maxActive:3,
      plans:PAPER_TRIAL_STRATEGIES.map(strategy=>({
        strategy,symbol:"",initial:0,status:"NO_BASELINE",runId:null,allowed:false,
      }))};
  }
  const last=Date.parse(baseline.last_tick??"");
  const baselineFresh=baseline.status==="RUNNING"&&
    Number.isFinite(last)&&last>0&&last<=now+5000&&now-last>=-5000&&now-last<180000;
  const plans=PAPER_TRIAL_STRATEGIES.map(strategy=>{
    const previous=runs.find(r=>r.symbol===baseline.symbol&&r.strategy===strategy);
    let status:PaperTrialStatus;
    if(previous?.id===baseline.id)status="BASELINE";
    else if(previous?.status==="RUNNING")status="RUNNING";
    else if(previous?.status==="HALTED")status="HALTED";
    else if(previous&&previous.initial!==baseline.initial)status="MISMATCHED_CAPITAL";
    else if(!baselineFresh)status="NO_FRESH_BASELINE";
    else if(activeCount>=3)status="MAX_ACTIVE";
    else if(previous?.status==="PAUSED")status="RESUME";
    else status="AVAILABLE";
    return {symbol:baseline.symbol,strategy,initial:baseline.initial,
      status,runId:previous?.id??null,
      allowed:status==="AVAILABLE"||status==="RESUME"} satisfies PaperTrialPlan;
  });
  return {baselineId:baseline.id,symbol:baseline.symbol,initial:baseline.initial,
    activeCount,maxActive:3,plans};
}

/** Time-matched descriptive readout; never an observed alpha ranking. */
export type PaperMatchedReadout={
  id:string;strategy:string;initial:number;
  commonReturnPct:number;commonMaxDrawdownPct:number;
};
export type PaperMatchedWindow={
  eligible:boolean;reason:"NEED_MULTIPLE_RUNS"|"NEED_SHARED_MARKS"|
    "NEED_30_SHARED_MINUTES"|"DESCRIPTIVE_ONLY";
  firstAt:number|null;lastAt:number|null;commonMinutes:number;
  readouts:PaperMatchedReadout[];
};
