import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createChartGestureFrameScheduler } from "../src/domain/chart-gesture-frames.ts";

const origin = { count: 48, endTime: null, futureBars: 8 };
const view = (endTime, futureBars = 8) => ({ count: 48, endTime, futureBars });
function harness() {
  const frames = new Map();
  const commits = [];
  let id = 0;
  const port = {
    request(cb) { frames.set(++id,cb); return id; },
    cancel(token) { frames.delete(token); },
    commit(next) { commits.push({...next}); },
  };
  const scheduler = createChartGestureFrameScheduler(port);
  return { frames, commits, scheduler, port };
}
const read = path => readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("V65 latest sees a queued frame before React renders the one-finger pan", () => {
  const h = harness(), target = view(1_800_000_000_000, 0);
  h.scheduler.reset(origin);
  h.scheduler.schedule(target);
  assert.equal(h.frames.size,1);
  assert.deepEqual(h.scheduler.latest(origin),target);
  assert.equal(h.commits.length,0);
  h.scheduler.flush();
  assert.deepEqual(h.commits,[target]);
  assert.equal(h.frames.size,0);
});

test("V65 rebase on second finger keeps queued pan as pinch origin", () => {
  const h = harness(), pan = view(1_800_000_000_000, 0);
  const pinch = { count: 34, endTime:pan.endTime, futureBars:0 };
  h.scheduler.reset(origin);
  h.scheduler.schedule(pan);
  const current = h.scheduler.latest(origin);
  h.scheduler.flush();
  h.scheduler.reset(current);
  h.scheduler.schedule(pinch);
  assert.deepEqual(h.scheduler.latest(origin),pinch);
  h.scheduler.flush();
  assert.deepEqual(h.commits,[pan,pinch]);
});

test("V65 ignores stale frame callbacks after rebase and cancellation", () => {
  const h = harness();
  h.scheduler.reset(origin);
  h.scheduler.schedule(view(1_800_000_000_000, 0));
  const pending = [...h.frames.values()][0];
  const latest = h.scheduler.latest(origin);
  h.scheduler.reset(latest);
  pending(); // Simulate an already queued but now invalid callback.
  assert.equal(h.commits.length,0);
  h.scheduler.cancel();
  assert.deepEqual(h.scheduler.latest(origin),origin);
});

test("V65 no queued motion returns an independent immutable view snapshot", () => {
  const h = harness();
  h.scheduler.reset(origin);
  const snap = h.scheduler.latest(origin);
  assert.deepEqual(snap,origin);
  snap.count=111;
  assert.equal(h.scheduler.latest(origin).count,48);
});

test("V65 keeps touch evidence, source prices, mobile readout and pointer safety", () => {
  const canvas=read("src/components/charts/veto-charts-canvas.tsx");
  const experience=read("src/components/charts/veto-charts-experience.tsx");
  const css=read("src/components/charts/veto-charts-v65-touch-lens.css");
  assert.match(canvas,/gestureFrames\.latest\(viewport\)/);
  assert.match(canvas,/gestureFrames\.flush\(\);\s*gestureFrames\.reset\(gestureOrigin\)/);
  assert.match(canvas,/if \(!canJoinChartGesture\(touches\.current\.size,gesture\.current\?\.multiTouch\?\?false,touches\.current\.has\(event\.pointerId\)\)\) \{\s*suppressClick\.current = true;\s*return;/);
  assert.match(canvas,/const points = \[\.\.\.touches\.current\.values\(\)\];\s*const multiTouch = points\.length > 1;/);
  const helper=read("src/domain/veto-charts-v84-gesture-drawings.ts");
  const body=helper.match(/export function canJoinChartGesture\([^\n]+\):boolean\{\n([\s\S]*?)\n\}/)?.[1];
  assert.ok(body);
  const join=new Function("tracked","multiTouch","duplicate",body);
  for(const tracked of [-1,0,1,2,3,1.5,NaN])for(const multi of [false,true])for(const duplicate of [false,true]){
    assert.equal(join(tracked,multi,duplicate),Number.isInteger(tracked)&&tracked>=0&&tracked<2&&!duplicate&&!(tracked===1&&multi));
  }
  assert.match(canvas,/if \(!touches\.current\.has\(event\.pointerId\)\) return;/);
  assert.match(canvas,/data-v58-visible-candle-close/);
  assert.match(canvas,/readV62EffortResult/);
  assert.match(experience,/data-v65-lens-expanded=\{lensExpanded \? "true" : "false"\}/);
  assert.match(experience,/aria-expanded=\{lensExpanded\}/);
  assert.match(experience,/selectedExplanation\.invalidation/);
  assert.match(css,/overflow-y:auto/);
  assert.match(css,/-webkit-line-clamp:unset/);
  assert.doesNotMatch(css,/\.v10-chart\s*\{/);
  assert.doesNotMatch(experience,/placeOrder|executeTrade|sendOrder/);
});
