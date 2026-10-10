import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
 VETO_TRAINING_PROVENANCE_A005,
 a005LineageStages,
 a005TimeIntegrityGates,
} from "../src/lib/alpha-factory-training-provenance-a005.ts";

test("A005 was bounded to actually observed real VETO training facts and does not overcount paired sides",()=>{
 const a=VETO_TRAINING_PROVENANCE_A005;
 const s=a.sample;
 assert.equal(a.status,"SOURCE_FACT_TIME_ORDERING_VERIFIED_FORECAST_CACHE_UNATTESTED");
 assert.equal(s.latestRows,4000);
 assert.equal(s.isTruncated,true);
 assert.equal(s.assets,10);
 assert.equal(s.longTrainingRows+s.shortTrainingRows,s.latestRows);
 assert.equal(s.distinctAssetEventTimes,2000);
 assert.equal(s.fullyPairedDirections,s.distinctAssetEventTimes);
 assert.equal(s.exactZeroSumDirectionPairs,s.distinctAssetEventTimes);
 assert.equal(s.assetByFiveMinTimeGroups,80);
 assert.equal(s.distinctFiveMinMarketPeriods,8);
 assert.equal(s.estimatedIndependentSamples,null);
 assert.ok(Date.parse(s.firstEventUTC)<Date.parse(s.lastEventUTC));
 assert.deepEqual(a005LineageStages().map(x=>x.value),[4000,2000,80,8]);
});

test("A005 temporal source sanity check is not falsely labeled proof of forecast cache independence",()=>{
 const a=VETO_TRAINING_PROVENANCE_A005;
 const t=a.sourceTiming;
 assert.equal(t.missingResolutionTimestamps,0);
 assert.equal(t.missingMaterializationTimestamps,0);
 assert.equal(t.resolutionBeforeSourceEvent,0);
 assert.equal(t.materializationBeforeSourceResolution,0);
 assert.equal(t.materializationBeforeSourceEvent,0);
 assert.ok(t.medianResolutionDelaySeconds>=300);
 assert.ok(t.p95ResolutionDelaySeconds>t.medianResolutionDelaySeconds);
 assert.equal(a005TimeIntegrityGates().length,4);
 assert.ok(a005TimeIntegrityGates().every(x=>x.count===0));
 assert.equal(a.conclusion.directTemporalChecksPass,true);
 assert.equal(a.conclusion.trueForecastCachePointInTimeIndependentlyVerified,false);
 assert.equal(a.conclusion.allHistoricalForecastInputsValidated,false);
 assert.equal(a.conclusion.enoughIndependentEventsForAlphaClaim,false);
 assert.equal(a.conclusion.execution,"NONE");
 assert.equal(a.conclusion.promotion,"BLOCKED");
 assert.ok(a.methodology.some(x=>x.includes("NOT proof")));
 assert.ok(a.methodology.some(x=>x.includes("NOT a complete training history")));
 assert.match(a.auditReceipts.protocolSha256,/^[a-f0-9]{64}$/);
 assert.match(a.auditReceipts.findingSha256,/^[a-f0-9]{64}$/);
 assert.match(a.auditReceipts.adversarialSha256,/^[a-f0-9]{64}$/);
});

test("Source audit is bounded and guest charts disclose training-cache provenance gap",()=>{
 const sql=readFileSync("research/alpha-factory/AF-A005-training-fact-temporal-integrity.sql","utf8");
 const page=readFileSync("src/routes/_shell.alpha-factory.tsx","utf8");
 assert.match(sql,/veto.admission_edge_training_facts/);
 assert.match(sql,/limit 4001/);
 assert.match(sql,/limit 4000/);
 assert.match(sql,/source_resolved_at/);
 assert.match(sql,/materialized_at/);
 assert.doesNotMatch(sql,/\b(insert into|delete from|update veto\.|drop table|truncate table)\b/i);
 assert.match(page,/VETO_TRAINING_PROVENANCE_A005/);
 assert.match(page,/a005LineageStages/);
 assert.match(page,/a005TimeIntegrityGates/);
 assert.match(page,/independently frozen digest|неизменяемый хеш/);
 assert.match(page,/NOT eight independent experiments|НЕ восемь независимых экспериментов/);
});
