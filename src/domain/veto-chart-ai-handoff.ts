import {
 AUTO_CHART_INTERVALS,AUTO_CHART_MS,AUTO_CHART_SYMBOLS,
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
    !Number.isFinite(handoff.analysis.at)||
    handoff.analysis.at%AUTO_CHART_MS[handoff.interval]!==0||
    handoff.analysis.at+AUTO_CHART_MS[handoff.interval]-1>handoff.computedAt||
    !Number.isFinite(handoff.analysis.latest)||handoff.analysis.latest<=0||
    !["UP","DOWN","SIDEWAYS"].includes(handoff.analysis.trend)||
    !Array.isArray(handoff.analysis.ema20)||
    !Array.isArray(handoff.analysis.ema50)||
    handoff.analysis.ema20.length!==handoff.analysis.count||
    handoff.analysis.ema50.length!==handoff.analysis.count)return false;
 const ema20=handoff.analysis.ema20.at(-1);
 const ema50=handoff.analysis.ema50.at(-1);
 const rsi=handoff.analysis.rsi14;
 const atr=handoff.analysis.atr14;
 return typeof ema20==="number"&&Number.isFinite(ema20)&&ema20>0&&
    typeof ema50==="number"&&Number.isFinite(ema50)&&ema50>0&&
    typeof rsi==="number"&&Number.isFinite(rsi)&&rsi>=0&&rsi<=100&&
    typeof atr==="number"&&Number.isFinite(atr)&&atr>=0;
}
