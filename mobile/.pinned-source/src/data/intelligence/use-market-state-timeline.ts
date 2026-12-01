import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { usePublicEvidence } from "./use-public-evidence";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";
import {
  MARKET_TIMELINE_LIMIT,
  projectMarketStateTimeline,
  type MarketStateHistoryRecord,
  type MarketTimelineWindow,
} from "@/domain/market-state-timeline";

/** RLS-public history. One asset and one bounded time window per request.
 * This is observational research only, never a live trading permission. */
export function useMarketStateTimeline(symbol: string, windowMinutes: MarketTimelineWindow) {
  const now=useEvidenceClock();
  const safeSymbol=PRODUCTION_DECISION_SYMBOLS.includes(symbol as (typeof PRODUCTION_DECISION_SYMBOLS)[number])
    ? symbol : PRODUCTION_DECISION_SYMBOLS[0];
  // Round query window to avoid new React Query keys on every evidence-clock tick.
  const queryMinute=Math.floor(now/60_000)*60_000;
  const since=new Date(queryMinute-windowMinutes*60_000).toISOString();
  const path="/veto_market_state_history"
    +"?select=symbol,entered_at,market_state,previous_state,data_quality_score,safety_score"
    +"&symbol=eq."+safeSymbol
    +"&entered_at=gte."+encodeURIComponent(since)
    +"&order=entered_at.desc"
    +"&limit="+MARKET_TIMELINE_LIMIT;
  const source=usePublicEvidence<MarketStateHistoryRecord>(path,15_000);
  const timeline=projectMarketStateTimeline({
    rows:source.rows,
    symbol:safeSymbol,
    now,
    windowMinutes,
  });
  return {...source,...timeline,symbol:safeSymbol,now};
}
