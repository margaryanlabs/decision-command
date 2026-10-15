import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {assessPaperRunners} from "../src/domain/paper-runner-health.ts";

const now=Date.parse("2026-10-15T02:00:00Z");
const agent=(id,last_tick,status="RUNNING")=>({id,symbol:"BTC",strategy:"MOMENTUM",last_tick,status});
test("two RUNNING records are not automatically two healthy paper workers",()=>{
 const state=assessPaperRunners([
  agent("one","2026-10-15T00:24:20Z"),
  agent("two","2026-10-15T00:24:19Z"),
 ],now);
 assert.equal(state.state,"DEGRADED");
 assert.equal(state.running,2);
 assert.equal(state.stale,2);
 assert.equal(state.fresh,0);
 assert.ok(state.lines.every(l=>l.status==="STALE"&&l.lagMinutes===96));
});
test("a fresh tick requires a real source timestamp within 3 minutes",()=>{
 const s=assessPaperRunners([
  agent("one","2026-10-15T01:59:30Z"),
  agent("two","2026-10-15T01:59:40Z"),
 ],now);
 assert.equal(s.state,"HEALTHY");
 assert.equal(s.fresh,2);
 assert.equal(s.stale,0);
});
test("missing and future-dated ticks are rejected",()=>{
 const s=assessPaperRunners([
  agent("one",null),
  agent("two","2026-10-15T02:09:00Z"),
  agent("pause",null,"PAUSED"),
 ],now);
 assert.equal(s.state,"DEGRADED");
 assert.deepEqual(s.lines.map(l=>l.status),["NO_TICK","FUTURE_TICK"]);
 assert.equal(s.running,2);
 assert.equal(assessPaperRunners([agent("pause",null,"PAUSED")],now).state,"NO_ACTIVE");
});
test("worker does not call genuine auth failure on PostgREST/database timeouts",()=>{
 const worker=readFileSync(new URL("../supabase/functions/veto-paper-lab-worker/index.ts",import.meta.url),"utf8");
 assert.match(worker,/if \(authorized\.error\) return json\(\{ error: "SCHEDULER_AUTH_BACKEND_UNAVAILABLE" \}, 503\)/);
 assert.match(worker,/if \(authorized\.data !== true\) return json\(\{ error: "UNAUTHORIZED" \}, 401\)/);
 assert.doesNotMatch(worker,/error: authorized\.error|JSON\.stringify\(authorized\.error\)/);
 assert.doesNotMatch(worker,/createOrder|withdraw|transferMoney/);
});
test("overview and research share the same no-fake-heartbeat warning",()=>{
 const ui=readFileSync(new URL("../src/components/agent/server-paper-lab.tsx",import.meta.url),"utf8");
 const anchor=ui.indexOf('id="veto-paper-runner-health"');
 assert.ok(anchor>0);
 assert.ok(anchor<ui.indexOf('<PaperCandlestickChart'));
 assert.match(ui,/runnerHealth\.stale\}\/\{runnerHealth\.running/);
 assert.match(ui,/runnerHealth\.lines\.filter/);
});
