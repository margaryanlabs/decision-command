import type { ChartViewport } from "./chart-viewport.ts";

/**
 * Browser-frame gesture update scheduler.
 *
 * The caller is responsible for calculating each viewport from the real closed
 * candle slice and the ORIGINAL pointer-down viewport. This object only
 * coalesces redundant UI commits; it does not change price or chart math.
 *
 * Keep the frame port injectable so fast touch streams, cancellation, and
 * final-pointer-up flushing can be tested with a deterministic fake clock.
 */
export type ChartGestureFramePort = {
  request: (callback: () => void) => number;
  cancel: (id: number) => void;
  commit: (viewport: ChartViewport) => void;
};

export function createChartGestureFrameScheduler(port: ChartGestureFramePort) {
  let frame: number | null = null;
  let generation = 0;
  let pending: ChartViewport | null = null;
  let last: ChartViewport | null = null;

  const same = (a: ChartViewport | null, b: ChartViewport): boolean =>
    a != null &&
    a.count === b.count &&
    a.endTime === b.endTime &&
    // V13 forward pan may change ONLY futureBars. Omitting this silently
    // discards right-side time navigation on touch devices.
    (a.futureBars ?? 0) === (b.futureBars ?? 0);

  const commitPending = () => {
    const ready = pending;
    pending = null;
    if (ready && !same(last, ready)) {
      last = ready;
      port.commit(ready);
    }
  };

  const cancelPending = () => {
    generation++; // invalidate even a callback already queued for execution
    if (frame !== null) port.cancel(frame);
    frame = null;
    pending = null;
  };

  return {
    /** Start of a new independent touch stream. */
    reset: (origin: ChartViewport) => {
      cancelPending();
      last = origin;
    },
    /** One browser-frame callback maximum, regardless of incoming move rate. */
    schedule: (next: ChartViewport) => {
      if (same(pending ?? last, next)) return;
      // Preserve the whole viewport; otherwise the empty future-time axis
      // vanishes exactly when a drag is coalesced into an animation frame.
      pending = { ...next };
      if (frame !== null) return;
      const token = generation;
      frame = port.request(() => {
        if (token !== generation) return;
        frame = null;
        commitPending();
      });
    },
    /**
     * Snapshot the most recent intended viewport, including a move waiting
     * for the next animation frame. A second finger can arrive before React
     * renders the preceding one-finger pan; using the stale prop causes a
     * visible jump as pinch begins.
     *
     * Read-only snapshot, never a market-data mutation.
     */
    latest: (fallback: ChartViewport): ChartViewport => ({ ...(pending ?? last ?? fallback) }),
    /** Final release must not lose its most recent target between frames. */
    flush: () => {
      generation++;
      if (frame !== null) port.cancel(frame);
      frame = null;
      commitPending();
    },
    /** Cancel/interruption must never trigger delayed viewport commits. */
    cancel: () => {
      cancelPending();
      last = null;
    },
  };
}


/** Coalesce resize/visual viewport/observer bursts into one latest layout
 * read per frame. Disposed observers cannot publish a late measurement.
 * Separate from gesture commits; this does not change viewport math. */
export function createChartLayoutFrameScheduler(port:{request:(callback:()=>void)=>number;cancel:(id:number)=>void;measure:()=>void}){
 let frame:number|null=null;
 let disposed=false;
 return {
  schedule(){
   if(disposed||frame!==null)return;
   frame=port.request(()=>{
    if(disposed)return;
    frame=null;
    port.measure();
   });
  },
  dispose(){
   disposed=true;
   if(frame!==null)port.cancel(frame);
   frame=null;
  },
 };
}
