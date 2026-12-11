import {analyzeNativeFixedChart} from "./auto-chart-analysis.ts";
import {analyzeChartStructure,MIN_CHART_STRUCTURE_BARS} from "./veto-charts-structure.ts";
import {historicalCandlePrefix,nearestReconstructedLevel} from "./veto-candle-forensics.ts";
import {exactStructureEvidence} from "./veto-exact-candle-evidence.ts";
import {nativeCandleSpan,type ChartCandleVenue,type NativeChartInterval} from "./chart-native-intervals.ts";
import type {Candle} from "../data/market/market-intelligence.ts";
/** Both renderers call this exact historical reconstruction; no current object registry. */
export function reconstructCandleForensics(rows:readonly Candle[],time:number,cutoff:number,venue:ChartCandleVenue,interval:NativeChartInterval){
 const span=nativeCandleSpan(venue,interval);
 const prefix=historicalCandlePrefix(rows,time,cutoff,span);
 if(!prefix)return null;
 const at=time+1;
 const reconstructed=analyzeNativeFixedChart(prefix,venue,interval,at);
 if(reconstructed.status!=="READY"||reconstructed.lastCloseTime!==time||reconstructed.rows.length!==prefix.length)return null;
 const last=reconstructed.rows.at(-1)!;
 const level=nearestReconstructedLevel([...reconstructed.supports,...reconstructed.resistances],last.close,time);
 const distance=level?(last.close/level.price-1)*100:null;
 const structure=analyzeChartStructure(reconstructed);
 const events=structure.events.filter(e=>e.time===time).flatMap(e=>{
  const confirmed=reconstructed.rows[e.brokenPivot.index+3]?.closeTime;
  if(confirmed==null)return [];
  const evidence=exactStructureEvidence(reconstructed.rows,{kind:e.kind,time:e.time,close:e.close,pivotTime:e.brokenPivot.time,pivotConfirmedAt:confirmed,pivotPrice:e.brokenPivot.price},at,span);
  return evidence?[{kind:e.kind,pivotPrice:e.brokenPivot.price,evidence}]:[];
 });
 return {level,distance:distance!==null&&Number.isFinite(distance)?distance:null,events,structureReady:reconstructed.rows.length>=MIN_CHART_STRUCTURE_BARS,historyBars:reconstructed.rows.length};
}
export type HistoricalCandleForensics=NonNullable<ReturnType<typeof reconstructCandleForensics>>;
