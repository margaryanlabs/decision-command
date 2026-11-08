/**
 * VETO Charts V81: the legacy DOM reference is permitted ONLY inside
 * the explicit ?perf=1 diagnostics. All ordinary users stay on the
 * batched observed-candle renderer.
 *
 * A/B results are not causal proof of a specific GPU gain. Hold viewport,
 * data, layers and device equal before comparing gesture medians.
 */
import type {V79GestureSummary} from "./veto-charts-v79-frame-samples.ts";
import {formatV80GestureReport,summarizeV80GestureSession}
  from "./veto-charts-v80-perf-session.ts";

export type V81RendererMode="batch"|"legacy";
export const V81_MIN_CONTROL_SWIPES=5;

export function v81RequestedRenderer(
  search:string,standaloneReview:boolean,
):V81RendererMode{
  if(!standaloneReview||typeof search!=="string"||search.length>512)
    return "batch";
  const params=new URLSearchParams(search);
  if(params.getAll("perf").length!==1||params.get("perf")!=="1")
    return "batch";
  if(params.getAll("renderer").length!==1)return "batch";
  return params.get("renderer")==="legacy"?"legacy":"batch";
}

export function v81RendererLabel(mode:V81RendererMode):string{
  return mode==="batch"?"BATCH / V79":"LEGACY / DOM";
}

export function v81CompareRendererSamples(
  batch:readonly V79GestureSummary[],legacy:readonly V79GestureSummary[],
):{batchFps:number;legacyFps:number;deltaFps:number}|null{
  const a=summarizeV80GestureSession(batch);
  const b=summarizeV80GestureSession(legacy);
  // A single lucky swipe is not a valid A/B performance comparison.
  if(!a||!b||a.gestures<V81_MIN_CONTROL_SWIPES||b.gestures<V81_MIN_CONTROL_SWIPES)
    return null;
  return {
    batchFps:a.medianFps,legacyFps:b.medianFps,
    deltaFps:Math.round((a.medianFps-b.medianFps)*10)/10,
  };
}

export function v81ComparisonReport(
  batch:readonly V79GestureSummary[],legacy:readonly V79GestureSummary[],
):string|null{
  const first=formatV80GestureReport(batch);
  const second=formatV80GestureReport(legacy);
  if(!first&&!second)return null;
  const comparison=v81CompareRendererSamples(batch,legacy);
  return [
    "VETO CHARTS V81 / CONTROLLED RENDERER A-B",
    "Run 5+ similar-length swipes on each renderer.",
    "Results are browser main-thread rAF cadence only, NOT paint or GPU FPS.",
    "Unverified until measured on the same device/market/timeframe/viewport.",
    "",
    "BATCH / V79",
    first??"No qualifying gestures",
    "",
    "LEGACY / DOM",
    second??"No qualifying gestures",
    ...(comparison?["",
      "Median rAF FPS difference (batch - legacy): "+comparison.deltaFps.toFixed(1)]
      :[]),
  ].join("\n");
}
