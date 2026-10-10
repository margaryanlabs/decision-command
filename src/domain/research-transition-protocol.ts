import type { MarketStateTimelinePoint } from "./market-state-timeline.ts";

/**
 * Exploratory protocol: are recorded VETO -> WAIT transitions within 120 s
 * common in a bounded public Market State event window?
 *
 * This is transition research, NOT prices, signal efficacy, or profitable trade
 * outcomes. Requires enough observed VETO departures before interpreting rate.
 */
export const VETO_REVERSAL_WINDOW_MS = 120_000;
export const MIN_VETO_TRANSITIONS = 20;
export type TransitionPair = {
  id: string;
  at: number;
  elapsedSeconds: number;
  previous: MarketStateTimelinePoint["state"];
  next: MarketStateTimelinePoint["state"];
};
export type TransitionStudy = {
  observedRows: number;
  transitionPairs: number;
  vetoDepartures: number;
  fastVetoToWait: number;
  reversalsPerVetoDeparture: number | null;
  verdict: "NO_SAMPLE" | "UNDERPOWERED" | "EXPLORATORY";
  pairs: TransitionPair[];
  firstAt: number | null;
  lastAt: number | null;
};

export function analyzeMarketTransitions(points: readonly MarketStateTimelinePoint[], symbol: string): TransitionStudy {
  // An investigation is scoped to exactly one symbol. Never combine assets to
  // inflate sample size or create a transition across unrelated markets.
  const sorted = points.filter(row => row.symbol === symbol && Number.isFinite(row.at)).sort((a,b)=>a.at-b.at || a.id.localeCompare(b.id));
  const pairs: TransitionPair[] = [];
  let vetoDepartures=0;
  let fastVetoToWait=0;
  for(let i=1;i<sorted.length;i++){
    const previous=sorted[i-1]!;
    const next=sorted[i]!;
    if(next.symbol!==previous.symbol || next.at<=previous.at || next.state===previous.state)continue;
    const elapsedSeconds=(next.at-previous.at)/1_000;
    if(previous.state==="VETO"){
      vetoDepartures++;
      if(next.state==="WAIT" && elapsedSeconds*1000<=VETO_REVERSAL_WINDOW_MS)fastVetoToWait++;
    }
    pairs.push({id:previous.id+"::"+next.id,at:next.at,elapsedSeconds,previous:previous.state,next:next.state});
  }
  return {
    observedRows:sorted.length,
    transitionPairs:pairs.length,
    vetoDepartures,
    fastVetoToWait,
    reversalsPerVetoDeparture:vetoDepartures===0?null:fastVetoToWait/vetoDepartures,
    verdict: sorted.length===0?"NO_SAMPLE":vetoDepartures<MIN_VETO_TRANSITIONS?"UNDERPOWERED":"EXPLORATORY",
    pairs,
    firstAt:sorted[0]?.at??null,
    lastAt:sorted.at(-1)?.at??null,
  };
}
