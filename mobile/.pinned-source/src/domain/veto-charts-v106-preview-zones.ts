import type { V89DemoPivot } from "./veto-charts-v89-hero-scene.ts";

/** Verified replay DEMO pivots only. Never real quotes or forward predictions.
 * A zone enters the preview after the two right-side confirming candles exist.
 */
export type V106DemoZone = {
  id:string;
  kind:"RESISTANCE"|"SUPPORT";
  price:number;
  fromIndex:number;
  confirmedAt:number;
  lower:number;
  upper:number;
};
export function v106VerifiedDemoZones(
  pivots:readonly V89DemoPivot[],visibleCount:number,
):V106DemoZone[]{
  if(!Number.isSafeInteger(visibleCount)||visibleCount<5)return [];
  const result:V106DemoZone[]=[];
  for(const kind of ["high","low"] as const){
    const pivot=[...pivots].reverse().find(item=>
      item.kind===kind && item.index>=2 &&
      Number.isSafeInteger(item.confirmedAt) &&
      item.confirmedAt<visibleCount &&
      Number.isFinite(item.value) && item.value>0 &&
      item.index+2<=item.confirmedAt
    );
    if(pivot){
      result.push({
        id:kind+":"+pivot.index,
        kind:kind==="high"?"RESISTANCE":"SUPPORT",
        price:pivot.value,
        fromIndex:pivot.index,
        confirmedAt:pivot.confirmedAt,
        lower:pivot.value-1.65,
        upper:pivot.value+1.65,
      });
    }
  }
  return result;
}
