import test from "node:test";
import assert from "node:assert/strict";
import { createChartFrameValue } from "../src/domain/chart-frame-value.ts";
function setup(){
  let id=0;
  const callbacks=new Map(),commits=[];
  const scheduler=createChartFrameValue({
    request:fn=>{callbacks.set(++id,fn);return id;},
    cancel:key=>callbacks.delete(key),
    commit:value=>commits.push(value),
  });
  return {scheduler,callbacks,commits,tick(){const list=[...callbacks.values()];callbacks.clear();for(const fn of list)fn();}};
}
test("120 pointer values within one frame commit only the last value",()=>{
  const {scheduler,callbacks,commits,tick}=setup();
  for(let i=0;i<120;i++)scheduler.schedule(i);
  assert.equal(callbacks.size,1);
  assert.equal(scheduler.latest(-1),119);
  assert.deepEqual(commits,[]);
  tick();
  assert.deepEqual(commits,[119]);
  assert.equal(scheduler.latest(-1),-1);
});
test("wheel values compose against queued viewport instead of dropping deltas",()=>{
  const {scheduler,tick,commits}=setup();
  for(let i=0;i<5;i++)scheduler.schedule(scheduler.latest(100)*.9);
  tick();
  assert.equal(commits.length,1);
  assert.ok(Math.abs(commits[0]-100*.9**5)<1e-9);
});
test("release flushes final value, even when the queued callback is already captured",()=>{
  const {scheduler,callbacks,commits,tick}=setup();
  scheduler.schedule(2);
  const stale=[...callbacks.values()][0];
  scheduler.flush();stale();tick();
  assert.deepEqual(commits,[2]);
  assert.equal(callbacks.size,0);
});
test("cancel invalidates old callbacks without deleting a later gesture",()=>{
  const {scheduler,callbacks,commits,tick}=setup();
  scheduler.schedule(1);
  const stale=[...callbacks.values()][0];
  scheduler.cancel();scheduler.schedule(3);stale();tick();
  assert.deepEqual(commits,[3]);
});
