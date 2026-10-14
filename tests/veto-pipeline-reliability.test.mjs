import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { assessVetoPipeline, VETO_PIPELINE_STAGES } from "../src/domain/veto-pipeline-reliability.ts";

const row=(dataset,symbol,status="LIVE",age=1200)=>({
  dataset, instrument_id:symbol, effectiveStatus:status,
  evidenceAgeMs:age, projectionAgeMs:2000,
  observed_at:"2026-10-15T00:00:00Z",
});
const full=(symbol="BTC")=>VETO_PIPELINE_STAGES.map(stage=>row(stage,symbol));
const bySymbol=(result,symbol="BTC")=>result.assets.find(x=>x.symbol===symbol);

test("10 distinct assets require all four actual public pipeline stages",()=>{
 const r=assessVetoPipeline(full(), "LIVE");
 assert.equal(r.inspectedAssets,10);
 assert.equal(r.currentAssets,1);
 assert.equal(bySymbol(r).diagnosis,"CURRENT");
 assert.equal(bySymbol(r).authorizesTrade,false);
 assert.equal(bySymbol(r,"LINK").diagnosis,"SOURCE_CHECKPOINT_NOT_CURRENT");
});

test("fresh orderbook cannot mask stalled scoring",()=>{
 const rows=full().map(x=>x.dataset==="features"?row("features","BTC","DEGRADED",90000):x);
 const r=assessVetoPipeline(rows,"LIVE");
 assert.equal(bySymbol(r).diagnosis,"SCORING_NOT_CURRENT");
 assert.equal(bySymbol(r).stages.orderbook.status,"LIVE");
 assert.equal(bySymbol(r).stages.features.evidenceAgeMs,90000);
});

test("distinguish state publication from delayed decisions",()=>{
 const stateRows=full().map(x=>x.dataset==="market"?row("market","BTC","PENDING"):x);
 assert.equal(bySymbol(assessVetoPipeline(stateRows,"LIVE")).diagnosis,"MARKET_STATE_NOT_CURRENT");
 const decisionRows=full().map(x=>x.dataset==="decision"?row("decision","BTC","DEGRADED"):x);
 assert.equal(bySymbol(assessVetoPipeline(decisionRows,"LIVE")).diagnosis,"DECISION_NOT_CURRENT");
});

test("failed public read forbids green health even with old cached rows",()=>{
 const r=assessVetoPipeline(full(),"DEGRADED");
 assert.equal(r.transportVerified,false);
 assert.equal(r.currentAssets,0);
 assert.equal(bySymbol(r).diagnosis,"READ_MODEL_UNAVAILABLE");
});

test("missing orderbook checkpoint is not misidentified as a score failure",()=>{
 const r=assessVetoPipeline(full().filter(x=>x.dataset!=="orderbook"),"LIVE");
 assert.equal(bySymbol(r).diagnosis,"SOURCE_CHECKPOINT_NOT_CURRENT");
 assert.equal(bySymbol(r).stages.orderbook.status,"MISSING");
});

test("source ACK public projection uses bounded per-symbol persisted checkpoint rather than synthetic feed state",()=>{
  const source=readFileSync(new URL("../services/veto_intelligence/veto_intelligence/data_health.py",import.meta.url),"utf8");
  assert.match(source,/select 'orderbook',s\.symbol,cp\.observed_at/);
  assert.match(source,/left join veto\.ingestion_checkpoints cp/);
  assert.match(source,/cp\.venue='bybit' and cp\.feed='orderbook' and cp\.symbol=s\.symbol/);
  assert.match(source,/'Durable market-source ACK',30/);
  assert.match(source,/insert into public\.veto_data_health_latest/);
  assert.doesNotMatch(source,/cp\.best_bid|cp\.api_key|cp\.private_key/);
});
