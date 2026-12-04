import test from "node:test";
import assert from "node:assert/strict";
import {parseEyeReplayUtc,selectEyeReplaySnapshot} from "../src/domain/eye-event-replay.ts";
const t=1800000000000;
const cap=(at,marker)=>({capturedAt:at,snapshot:{events:[{id:marker}],feeds:[]}});
test("UTC input is strict and never interpreted in device timezone",()=>{
 assert.equal(parseEyeReplayUtc("2026-11-30T12:30"),Date.parse("2026-11-30T12:30:00Z"));
 for(const s of ["2026-02-30T12:00","2026-11-30T24:00","2026-11-30T12:00Z","bad",""])assert.equal(parseEyeReplayUtc(s),null);
});
test("select last available snapshot rather than present feed",()=>{
 const captures=[cap(t,"a"),cap(t+10,"b")];
 assert.equal(selectEyeReplaySnapshot(captures,t+9,0).snapshot.events[0].id,"a");
 assert.equal(selectEyeReplaySnapshot(captures,t+10,0).snapshot.events[0].id,"b");
});
test("missing and evicted history do not leak future capture time",()=>{
 const captures=[cap(t,"a")];
 for(const [discarded,state] of [[0,"NO_CAPTURE"],[1,"OUTSIDE_RETENTION"]]){
  assert.deepEqual(selectEyeReplaySnapshot(captures,t-1,discarded),{storage:"PROCESS_MEMORY",requestedAt:t-1,state,capturedAt:null,snapshot:null});
 }
});
test("snapshot copies are isolated from buffer mutation",()=>{
 const captures=[cap(t,"a")];const result=selectEyeReplaySnapshot(captures,t,0);
 result.snapshot.events[0].id="b";assert.equal(captures[0].snapshot.events[0].id,"a");
});
test("invalid cutoff and nonmonotonic capture order fail closed",()=>{
 assert.equal(selectEyeReplaySnapshot([],NaN,0),null);
 assert.equal(selectEyeReplaySnapshot([cap(t,"a"),cap(t,"b")],t,0),null);
});
