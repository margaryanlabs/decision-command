/**
 * VETO Charts V78 — viewport-independent receipt indexes and point-in-time
 * evidence selection. Pure functions, never mutate market observations.
 */
import type {Candle} from "../data/market/market-intelligence.ts";
import type {ChartIntelligenceObject} from "./chart-intelligence.ts";
import type {NativeChartInterval} from "./chart-native-intervals.ts";

/** One index per immutable source slice, NOT one Map per mobile pan frame. */
export function candleCloseTimeIndex(rows:readonly Pick<Candle,"closeTime">[]):Map<number,number>{
  return new Map(rows.map((row,index)=>[row.closeTime,index]));
}

/**
 * Preserve old nearest-prior-level ranking exactly:
 * abs distance to the candle close, then oldest confirming timestamp;
 * if still tied, first object in the source registry wins (stable sort).
 * A zone confirmed AFTER the candle or anchored in its future is ineligible.
 */
export function nearestEligibleCandleZone<I extends NativeChartInterval>(
  objects:readonly ChartIntelligenceObject<I>[],
  candleCloseTime:number,
  candleClosePrice:number,
):ChartIntelligenceObject<I>|undefined {
  if(!Number.isFinite(candleCloseTime)||
    !Number.isFinite(candleClosePrice)||candleClosePrice<=0)return undefined;
  let nearest:ChartIntelligenceObject<I>|undefined;
  let bestDistance=Infinity;
  for(const object of objects){
    if(!object.kind.endsWith("zone")||
      !(object.confirmedAt<=candleCloseTime)||
      !object.anchors.every(anchor=>anchor.time<=candleCloseTime)||
      !Number.isFinite(object.price)||object.price<=0)continue;
    const distance=Math.abs(object.price-candleClosePrice);
    if(distance<bestDistance||
      (distance===bestDistance&&nearest!=null&&
       object.confirmedAt<nearest.confirmedAt)){
      nearest=object;
      bestDistance=distance;
    }
  }
  return nearest;
}
