/** Chromium QA measurements, not a physical-device SLA. */
export function frameMetrics(timestamps){
 if(!Array.isArray(timestamps)||timestamps.length<2||timestamps.some((t,i)=>!Number.isFinite(t)||(i>0&&t<=timestamps[i-1])))throw Error('INVALID_FRAME_SAMPLE');
 const intervals=timestamps.slice(1).map((t,i)=>t-timestamps[i]);
 const duration=timestamps.at(-1)-timestamps[0];
 const sorted=[...intervals].sort((a,b)=>a-b);
 return {frames:intervals.length,durationMs:duration,fps:intervals.length*1000/duration,p95FrameMs:sorted[Math.ceil(sorted.length*.95)-1],maxFrameMs:sorted.at(-1),over33Ms:intervals.filter(t=>t>33.3333333333).length};
}
export function performanceSampleReady(plots,expected){
 return Number.isInteger(expected)&&expected>0&&Array.isArray(plots)&&plots.length===expected&&plots.every(p=>Number.isFinite(p.width)&&p.width>100&&Number.isFinite(p.height)&&p.height>100&&Number.isInteger(p.candles)&&p.candles>0&&p.observed===true&&Number.isFinite(p.close)&&p.close>0);
}
