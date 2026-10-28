import {
 AUTO_CHART_INTERVALS,AUTO_CHART_SYMBOLS,
 type ChartInterval,type TechnicalReadout,
} from "./veto-auto-chart-analysis.ts";

/** Verified candle research passed from Chart to source-only Telegram AI.
 * This is not a VETO Core publication, order permission or executable quote.
 */
export type VetoChartAiHandoff={
 symbol:string;interval:ChartInterval;
 source:"HYPERLIQUID_PUBLIC_CLOSED";
 computedAt:number;expiresAt:number;
 analysis:TechnicalReadout;
};

/** Fail closed when the requested asset or validated candle source expires. */
export function freshVetoChartAiHandoff(
 handoff:VetoChartAiHandoff|null,now:number,symbol:string,
):handoff is VetoChartAiHandoff {
 if(!handoff||!Number.isFinite(now)||!AUTO_CHART_SYMBOLS.some(s=>s===symbol)||
    handoff.symbol!==symbol||
    !AUTO_CHART_INTERVALS.some(i=>i===handoff.interval)||
    handoff.source!=="HYPERLIQUID_PUBLIC_CLOSED"||
    !Number.isFinite(handoff.computedAt)||handoff.computedAt>now+1_000||
    !Number.isFinite(handoff.expiresAt)||handoff.expiresAt<=now||
    handoff.expiresAt-handoff.computedAt>35_001||
    !handoff.analysis||!Number.isSafeInteger(handoff.analysis.count)||
    handoff.analysis.count<55||handoff.analysis.count>250||
    !Number.isFinite(handoff.analysis.at)||handoff.analysis.at>now||
    !Number.isFinite(handoff.analysis.latest)||handoff.analysis.latest<=0)return false;
 return true;
}
