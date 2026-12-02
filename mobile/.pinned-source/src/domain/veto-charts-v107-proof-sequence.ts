import type {DemoCandle} from "./veto-charts-v87-demo-candles.ts";
import type {V89DemoPivot} from "./veto-charts-v89-hero-scene.ts";
import type {V106DemoZone} from "./veto-charts-v106-preview-zones.ts";

export type V107ProofStage = "OBSERVING" | "STRUCTURE_VERIFIED";
export type V107ProofReadout = {
  stage:V107ProofStage;
  closedCount:number;
  totalCount:number;
  candleIndex:number | null;
  candle:DemoCandle | null;
  confirmedPivots:number;
  zone:V106DemoZone | null;
  confirmedOnCandle:number | null;
};

/** Only data in the user's current replay window may appear here.
 * The demo is intentionally normalized: no price, PnL, probability or signal. */
export function buildV107ProofReadout(
  candles:readonly DemoCandle[],
  visibleCount:number,
  pivots:readonly V89DemoPivot[],
  zones:readonly V106DemoZone[],
  selectedIndex:number | null,
):V107ProofReadout {
  const safeCount=Number.isSafeInteger(visibleCount)
    ? Math.max(0,Math.min(candles.length,visibleCount)) : 0;
  const validIndex=selectedIndex!==null &&
    Number.isSafeInteger(selectedIndex) && selectedIndex>=0 &&
    selectedIndex<safeCount;
  const candleIndex=safeCount
    ? validIndex ? selectedIndex : safeCount-1
    : null;
  const verifiedPivots=pivots.filter(p=>
    Number.isSafeInteger(p.confirmedAt) &&
    p.confirmedAt<safeCount && p.index>=0 && p.index<safeCount
  );
  const verifiedZones=zones.filter(z=>
    Number.isSafeInteger(z.confirmedAt) &&
    z.confirmedAt<safeCount && z.fromIndex>=0 &&
    z.fromIndex<safeCount && Number.isFinite(z.price)
  );
  const zone=verifiedZones.sort((a,b)=>b.confirmedAt-a.confirmedAt)[0]??null;
  return {
    stage:zone?"STRUCTURE_VERIFIED":"OBSERVING",
    closedCount:safeCount,
    totalCount:candles.length,
    candleIndex,
    candle:candleIndex===null?null:candles[candleIndex]??null,
    confirmedPivots:verifiedPivots.length,
    zone,
    confirmedOnCandle:zone?zone.confirmedAt+1:null,
  };
}
