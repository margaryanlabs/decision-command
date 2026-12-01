/**
 * VETO Charts V79 — honest in-browser gesture telemetry.
 * rAF sampling is a main-thread frame cadence proxy, NOT GPU/compositor FPS
 * and NOT proof of a completed React paint. No market data or PII collected.
 */
export type V79GestureSummary={
  frameCount:number;
  touchSamples:number;
  fps:number;
  frameP95Ms:number;
  touchToNextFrameP95Ms:number|null;
  longFrameRatioPct:number;
};
const percentile=(values:readonly number[],p:number):number=>{
  if(!values.length)return 0;
  const sorted=[...values].sort((a,b)=>a-b);
  return sorted[Math.max(0,Math.ceil(sorted.length*p)-1)]!;
};
export function summarizeV79GestureFrames(
  rawDeltas:readonly number[],rawTouchToFrame:readonly number[],
):V79GestureSummary|null{
  // Background frames and browser-suspended tabs must not distort the result.
  const frames=rawDeltas.filter(x=>Number.isFinite(x)&&x>0&&x<=1000);
  if(!frames.length)return null;
  const input=rawTouchToFrame.filter(x=>Number.isFinite(x)&&x>=0&&x<=1000);
  const total=frames.reduce((sum,n)=>sum+n,0);
  return {
    frameCount:frames.length,
    touchSamples:input.length,
    fps:Math.round(frames.length*1000/total*10)/10,
    frameP95Ms:Math.round(percentile(frames,.95)*10)/10,
    touchToNextFrameP95Ms:input.length
      ? Math.round(percentile(input,.95)*10)/10:null,
    longFrameRatioPct:Math.round(frames.filter(x=>x>50).length/frames.length*1000)/10,
  };
}
