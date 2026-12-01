const FOUR_HOURS_MS = 14_400_000;
const REGISTRATION_WINDOW_MS = 120_000;

export type RecordedDecisionClock = {
  anchor_id: string;
  reference_closed_at_ms: number;
  issuer_at_ms: number;
  recorded_at: string;
};

export type RecordedMarketMark = {
  anchor_id: string;
  subsequent_closed_bars: 1 | 6 | 24;
  source_closed_at_ms: number;
  observed_at: string;
};

const epoch = (value: number) =>
  Number.isSafeInteger(value) && value > 0 && value <= 8_640_000_000_000_000;
const timestamp = (value: string) =>
  /(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? Date.parse(value) : NaN;

/** Validate chronology using the existing V176 registration window and 4H horizons. */
export function validDecisionReplay(
  decisions: readonly RecordedDecisionClock[],
  marks: readonly RecordedMarketMark[],
): boolean {
  const decisionsById = new Map<string, RecordedDecisionClock>();
  for (const decision of decisions) {
    if (decisionsById.has(decision.anchor_id) ||
        !epoch(decision.reference_closed_at_ms) ||
        decision.reference_closed_at_ms % FOUR_HOURS_MS !== 0 ||
        !epoch(decision.issuer_at_ms) ||
        decision.reference_closed_at_ms > decision.issuer_at_ms ||
        !(Math.abs(timestamp(decision.recorded_at) - decision.issuer_at_ms) <= REGISTRATION_WINDOW_MS)) {
      return false;
    }
    decisionsById.set(decision.anchor_id, decision);
  }
  const markKeys = new Set<string>();
  for (const mark of marks) {
    const decision = decisionsById.get(mark.anchor_id);
    const key = mark.anchor_id + ":" + mark.subsequent_closed_bars;
    if (!decision || markKeys.has(key) ||
        ![1, 6, 24].includes(mark.subsequent_closed_bars) ||
        !epoch(mark.source_closed_at_ms) ||
        mark.source_closed_at_ms !== decision.reference_closed_at_ms + mark.subsequent_closed_bars * FOUR_HOURS_MS ||
        mark.source_closed_at_ms <= Math.max(decision.issuer_at_ms, timestamp(decision.recorded_at)) ||
        !(timestamp(mark.observed_at) >= mark.source_closed_at_ms)) {
      return false;
    }
    markKeys.add(key);
  }
  return true;
}


/** Recompute every displayed market mark using the same six-decimal rule
 * as the V175/V176 server projection. This checks consistency, not an
 * independent exchange signature or trading performance. */
export function validDecisionMarketMoves(
 decisions:readonly (RecordedDecisionClock & {reference_close:number})[],
 marks:readonly (RecordedMarketMark & {source_close:number;price_move_pct:number})[],
 now:number,
):boolean{
 if(!epoch(now)||!validDecisionReplay(decisions,marks))return false;
 const prices=new Map<string,number>();
 for(const d of decisions){
   if(!Number.isFinite(d.reference_close)||d.reference_close<=0||
      d.issuer_at_ms>now||timestamp(d.recorded_at)>now)return false;
   prices.set(d.anchor_id,d.reference_close);
 }
 for(const m of marks){
   const reference=prices.get(m.anchor_id);
   if(reference===undefined||!Number.isFinite(m.source_close)||m.source_close<=0||
      !Number.isFinite(m.price_move_pct)||timestamp(m.observed_at)>now)return false;
   const expected=Math.round((m.source_close/reference-1)*100*1_000_000)/1_000_000;
   if(!Number.isFinite(expected)||m.price_move_pct!==expected)return false;
 }
 return true;
}
