import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const worker=readFileSync(new URL("../services/veto_intelligence/veto_intelligence/pipeline_incidents.py",import.meta.url),"utf8");
const runner=readFileSync(new URL("../services/veto_intelligence/veto_intelligence/public_projection_runner.py",import.meta.url),"utf8");
const ui=readFileSync(new URL("../src/components/system/veto-pipeline-incident-timeline.tsx",import.meta.url),"utf8");
const route=readFileSync(new URL("../src/routes/system-status.tsx",import.meta.url),"utf8");

test("incident worker reads only existing persisted public four-stage health",()=>{
  assert.match(worker,/from public\.veto_data_health_latest/);
  assert.match(worker,/orderbook", "features", "market", "decision"/);
  assert.match(worker,/INTERUPTION_CONFIRM|INTERRUPTION_CONFIRM_SECONDS = 60/);
  assert.match(worker,/RECOVERY_CONFIRM_SECONDS = 30/);
  assert.match(worker,/HEALTH_PROJECTION_MAX_AGE_SECONDS = 15/);
  assert.match(worker,/pipeline_incident_loop/);
  assert.match(worker,/async with conn\.transaction\(\)/);
  assert.match(worker,/select distinct on \(metadata->>'symbol'\)/);
  assert.match(worker,/PIPELINE_INTERRUPTED/);
  assert.match(worker,/PIPELINE_RECOVERED/);
  assert.match(worker,/PIPELINE_STAGE_CHANGED/);
  assert.doesNotMatch(worker,/place_order\(|execute_trade\(|cancel_order\(|restart_service\(/);
});

test("incident observation remains separate from public health writer and descriptive work",()=>{
  assert.match(runner,/pipeline_incident_loop\(pool, symbols, worker_id\)/);
  assert.match(runner,/asyncio\.gather\(health_task, descriptive_task, incident_task\)/);
  assert.match(runner,/incident_task\.cancel\(\)/);
  assert.match(runner,/asyncio\.gather\(health_task, descriptive_task, incident_task, return_exceptions=True\)/);
});

test("public incident timeline is historical only, not a current BUY/SELL decision",()=>{
  assert.match(ui,/veto_runtime_incidents_latest\?select=/);
  assert.match(ui,/PIPELINE_RECOVERED/);
  assert.match(ui,/parseVetoPipelineIncident/);
  assert.match(ui,/event_type=in\.\(PIPELINE_INTERRUPTED,PIPELINE_STAGE_CHANGED,PIPELINE_RECOVERED\)/);
  assert.match(ui,/history\.length===0/);
  assert.match(ui,/an old interruption event must not be treated as a currently open incident/);
  assert.doesNotMatch(ui,/window\.localStorage|sessionStorage|createOrder|placeOrder/);
  assert.match(route,/<VetoPipelineIncidentTimeline \/>/);
});
