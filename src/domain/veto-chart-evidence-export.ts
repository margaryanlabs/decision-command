import {
 AUTO_CHART_INTERVALS,AUTO_CHART_MS,AUTO_CHART_SYMBOLS,
 type ChartInterval,type VerifiedChartBar,
} from "./veto-auto-chart-analysis.ts";

export type PublicCandleEvidence={
 symbol:string;interval:ChartInterval;source:"HYPERLIQUID_PUBLIC_CLOSED";
 observedAt:number;computedAt:number;expiresAt:number;bars:readonly VerifiedChartBar[];
};
export type CandleEvidenceExport={filename:string;csv:string;count:number};

/** Export only already-verified closed candles, with a reproducible source label.
 * This is source evidence, not an entry signal, an exchange quote or P&L.
 */
export function createVetoCandleEvidenceCsv(
 packet:PublicCandleEvidence|null,now:number,cutoffAt?:number,
):CandleEvidenceExport|null{
 if(!packet||!Number.isFinite(now)||packet.source!=="HYPERLIQUID_PUBLIC_CLOSED"||
    !AUTO_CHART_SYMBOLS.some(s=>s===packet.symbol)||
    !AUTO_CHART_INTERVALS.some(i=>i===packet.interval)||
    !Number.isFinite(packet.computedAt)||packet.computedAt>now+1_000||
    !Number.isFinite(packet.expiresAt)||packet.expiresAt<=now||
    !Number.isFinite(packet.observedAt)||!Array.isArray(packet.bars)||
    packet.bars.length<55||packet.bars.length>250)return null;
 const duration=AUTO_CHART_MS[packet.interval];
 let prior=-Infinity;
 for(const bar of packet.bars){
  if(!bar||!Number.isFinite(bar.at)||!Number.isFinite(bar.closedAt)||
     bar.at%duration!==0||Math.abs(bar.closedAt-(bar.at+duration-1))>1||
     bar.closedAt>now||bar.at<=prior||
     (prior!==-Infinity&&bar.at-prior!==duration)||
     ![bar.open,bar.high,bar.low,bar.close].every(x=>Number.isFinite(x)&&x>0)||
     !Number.isFinite(bar.volume)||bar.volume<0||
     bar.low>Math.min(bar.open,bar.close)||bar.high<Math.max(bar.open,bar.close))
   return null;
  prior=bar.at;
 }
 if(packet.observedAt!==packet.bars.at(-1)?.at)return null;
 const visible=cutoffAt===undefined?packet.bars:
  packet.bars.filter(bar=>bar.at<=cutoffAt);
 if(visible.length<55||visible.length>250||
    (cutoffAt!==undefined&&visible.at(-1)?.at!==cutoffAt))return null;
 const rows=[
  "source,symbol,interval,checked_at_utc,opened_at_utc,closed_at_utc,open,high,low,close,volume",
  ...visible.map(bar=>[
   packet.source,packet.symbol,packet.interval,
   new Date(packet.computedAt).toISOString(),new Date(bar.at).toISOString(),
   new Date(bar.closedAt).toISOString(),
   bar.open,bar.high,bar.low,bar.close,bar.volume,
  ].join(",")),
 ];
 const suffix=new Date(visible.at(-1)!.at).toISOString().replace(/[:.]/g,"-");
 return {filename:`VETO_${packet.symbol}_${packet.interval}_${suffix}.csv`,
   csv:rows.join("\r\n")+"\r\n",count:visible.length};
}
