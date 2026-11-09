import type {DemoCandle} from "./veto-charts-v87-demo-candles.ts";
import {v89ConfirmedDemoPivots, type V89DemoPivot} from "./veto-charts-v89-hero-scene.ts";

export type V109ChapterId = "OBSERVE" | "VERIFY" | "TEST" | "REVIEW";
export type V109Chapter = {
  id:V109ChapterId;
  visibleCount:number;
  focusIndex:number;
  pivot:V89DemoPivot | null;
};
export type V109Storyboard = {
  chapters:readonly V109Chapter[];
  current:V109Chapter;
  next:V109Chapter | null;
  /** Derived from closed demo candles visible NOW; no future pivots. */
  currentPivot:V89DemoPivot | null;
  latestClose:number | null;
  gapToPivot:number | null;
};

/** Establish narrative keyframes from confirmed pivots in deterministic
 * example candles, never from arbitrary fabricated BUY/SELL triggers.
 * Chapter navigation makes the user explicitly jump to a known demo frame;
 * the replay itself never exposes a future pivot before its confirmation.
 */
export function buildV109Chapters(candles:readonly DemoCandle[]):readonly V109Chapter[]{
  const total=candles.length;
  if(total<8)return [];
  const all=v89ConfirmedDemoPivots(candles,total);
  const first=all.find(p=>p.confirmedAt>=Math.floor(total*.28)) ?? all[0] ?? null;
  const later=all.find(p=>
    p.confirmedAt>=Math.floor(total*.58) &&
    (!first || p.confirmedAt>first.confirmedAt+2) &&
    (!first || p.kind!==first.kind)
  ) ?? all.find(p=>!first || p.confirmedAt>first.confirmedAt+2) ?? first;
  const observe=Math.max(5,Math.min(total,first?first.confirmedAt:Math.floor(total*.28)));
  const verify=Math.max(observe+1,Math.min(total,first?first.confirmedAt+1:Math.floor(total*.45)));
  const test=Math.max(verify+1,Math.min(total,later?later.confirmedAt+1:Math.floor(total*.76)));
  const clamp=(n:number)=>Math.min(total,Math.max(1,n));
  const chapters:V109Chapter[]=[
    {id:"OBSERVE",visibleCount:clamp(observe),focusIndex:clamp(observe)-1,pivot:null},
    {id:"VERIFY",visibleCount:clamp(verify),
      focusIndex:clamp(first?first.confirmedAt:verify)-1,pivot:first},
    {id:"TEST",visibleCount:clamp(test),
      focusIndex:clamp(later?later.confirmedAt:test)-1,pivot:later},
    {id:"REVIEW",visibleCount:total,focusIndex:total-1,pivot:all.at(-1)??null},
  ];
  // Keep distinct chapters even for shorter, irregular synthetic datasets.
  return chapters.filter((item,i)=>i===0||item.visibleCount>chapters[i-1]!.visibleCount);
}
export function v109AtCount(
  candles:readonly DemoCandle[],
  rawCount:number,
):V109Storyboard | null {
  const chapters=buildV109Chapters(candles);
  if(!chapters.length)return null;
  const visibleCount=Number.isSafeInteger(rawCount)?
    Math.min(candles.length,Math.max(0,rawCount)):0;
  const current=[...chapters].reverse().find(c=>visibleCount>=c.visibleCount)??chapters[0]!;
  const next=chapters.find(c=>c.visibleCount>visibleCount)??null;
  const known=v89ConfirmedDemoPivots(candles,visibleCount);
  const currentPivot=[...known].reverse().find(p=>p.confirmedAt<=visibleCount-1)??null;
  const close=visibleCount>0?candles[visibleCount-1]!.close:null;
  return {
    chapters,current,next,currentPivot,latestClose:close,
    gapToPivot:close!==null&&currentPivot?close-currentPivot.value:null,
  };
}

/** A deliberate pause at actual narrative keyframes rather than a fast
 * screen-saver where 40/40 finishes before a mobile visitor can inspect it.
 */
export function v109ReplayDelay(
  justRendered:number,chapters:readonly V109Chapter[],speed:number,
):number{
  const safeSpeed=Number.isFinite(speed)&&speed>0?speed:1;
  const hold=chapters.some(c=>c.visibleCount===justRendered&&c.id!=="REVIEW");
  return Math.round((hold?900:160)/safeSpeed);
}
