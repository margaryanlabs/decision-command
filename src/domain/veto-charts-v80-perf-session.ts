/**
 * VETO Charts V80: a private, reproducible, multi-gesture browser frame report.
 *
 * A requestAnimationFrame interval is a main-thread scheduling proxy only.
 * It does not measure GPU refresh rate, compositing, or React paint completion.
 * Input-to-next-rAF intervals are NOT true touch-to-photon latency.
 */
import type {V79GestureSummary} from "./veto-charts-v79-frame-samples.ts";

export const V80_MAX_GESTURES=12;
export const V80_MIN_GESTURE_FRAMES=4;

export type V80GestureSession={
  gestures:number;
  frameCount:number;
  touchSamples:number;
  medianFps:number;
  medianP95FrameMs:number;
  worstP95FrameMs:number;
  medianP95InputToRafMs:number|null;
  longFramePct:number;
};

const round1=(value:number):number=>Math.round(value*10)/10;
const median=(values:readonly number[]):number=>{
  const sorted=[...values].sort((a,b)=>a-b);
  if(!sorted.length)return 0;
  const middle=Math.floor(sorted.length/2);
  return sorted.length%2===1?sorted[middle]!:
    (sorted[middle-1]!+sorted[middle]!)/2;
};

/** Drop unusably short/noisy gestures instead of claiming a device FPS. */
export function isUsableV80Gesture(value:V79GestureSummary):boolean{
  return value.frameCount>=V80_MIN_GESTURE_FRAMES&&
    value.touchSamples>=1&&
    [value.fps,value.frameP95Ms,value.longFrameRatioPct]
      .every(n=>Number.isFinite(n)&&n>=0)&&value.fps>0;
}

/** Keep an in-memory rolling history, never write readings to storage. */
export function appendV80Gesture(
  samples:readonly V79GestureSummary[],next:V79GestureSummary|null,
):V79GestureSummary[]{
  if(!next||!isUsableV80Gesture(next))return [...samples];
  return [...samples.slice(-(V80_MAX_GESTURES-1)),next];
}

export function summarizeV80GestureSession(
  readings:readonly V79GestureSummary[],
):V80GestureSession|null{
  const values=readings.filter(isUsableV80Gesture);
  if(!values.length)return null;
  const frameCount=values.reduce((sum,value)=>sum+value.frameCount,0);
  const touchSamples=values.reduce((sum,value)=>sum+value.touchSamples,0);
  const inputs=values.map(value=>value.touchToNextFrameP95Ms)
    .filter((value):value is number=>value!==null&&Number.isFinite(value)&&value>=0);
  const estimatedLongFrames=values.reduce((sum,value)=>
    sum+value.frameCount*(value.longFrameRatioPct/100),0);
  return {
    gestures:values.length,
    frameCount,touchSamples,
    medianFps:round1(median(values.map(value=>value.fps))),
    medianP95FrameMs:round1(median(values.map(value=>value.frameP95Ms))),
    worstP95FrameMs:Math.max(...values.map(value=>value.frameP95Ms)),
    medianP95InputToRafMs:inputs.length?round1(median(inputs)):null,
    longFramePct:round1(estimatedLongFrames/frameCount*100),
  };
}

export function formatV80GestureReport(readings:readonly V79GestureSummary[]):string|null{
  const session=summarizeV80GestureSession(readings);
  if(!session)return null;
  const lines=[
    "VETO CHARTS V80 / LOCAL TOUCH FRAME REPORT",
    "Source: on-device requestAnimationFrame and touch event samples",
    "Scope: active chart gestures only; no market data or user identifiers",
    "This is NOT GPU FPS, React paint timing or touch-to-photon latency.",
    "Gestures: "+session.gestures,
    "Frames: "+session.frameCount,
    "Touch samples: "+session.touchSamples,
    "Median rAF FPS: "+session.medianFps.toFixed(1),
    "Median frame P95: "+session.medianP95FrameMs.toFixed(1)+" ms",
    "Worst gesture frame P95: "+session.worstP95FrameMs.toFixed(1)+" ms",
    "Median touch-to-next-rAF P95: "+(
      session.medianP95InputToRafMs===null?"unavailable":
      session.medianP95InputToRafMs.toFixed(1)+" ms"),
    "Frames >50 ms (weighted estimate): "+session.longFramePct.toFixed(1)+"%",
    "Per-gesture rAF FPS: "+readings.filter(isUsableV80Gesture)
      .map(value=>value.fps.toFixed(1)).join(", "),
  ];
  return lines.join("\n");
}
