import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parsePublicDatasetEvidence, formatPublicEvidenceNumber } from "../src/domain/public-dataset-proof.ts";

const now = Date.parse("2026-10-10T10:00:00Z");
const row = (component_id, truth, updated_at="2026-10-10T09:30:00Z", implementation_state="LIVE") => ({
 component_id, truth, updated_at, implementation_state, data_rights_status:"PROVIDER_SPECIFIC",
});
const rows=[
 row("clickhouse","ClickHouse production data plane measured from active physical parts; 674802060 active rows across raw/feature tables; critical freshness: feature_snapshots=LIVE,raw_orderbooks=LIVE,raw_trades=LIVE."),
 row("outcome-core","Canonical decision graph: 11250 decision records and 65098 measured decision outcomes."),
 row("multi-venue-streams","Configured auxiliary providers: binance,coinbase,deribit,hyperliquid,okx; physically observed raw providers: binance,coinbase,deribit,hyperliquid,okx."),
];
test("public evidence parses only current, allowlisted catalog aggregates",()=>{
 const proof=parsePublicDatasetEvidence(rows,now);
 assert.equal(proof.rawAndFeatureRows.value,674802060);
 assert.equal(proof.decisionRecords.value,11250);
 assert.equal(proof.measuredOutcomes.value,65098);
 assert.deepEqual(proof.observedVenues,["binance","coinbase","deribit","hyperliquid","okx"]);
 assert.equal(proof.rawAndFeatureRows.status,"CURRENT");
 assert.equal(proof.measuredOutcomes.status,"CURRENT");
 assert.notEqual(formatPublicEvidenceNumber(674802060,"en"),"—");
});
test("a stale report is never presented as a live counter",()=>{
 const old=rows.map(r=>({...r,updated_at:"2026-10-01T00:00:00Z"}));
 const proof=parsePublicDatasetEvidence(old,now);
 assert.equal(proof.rawAndFeatureRows.value,null);
 assert.equal(proof.decisionRecords.value,null);
 assert.equal(proof.measuredOutcomes.status,"STALE");
 assert.deepEqual(proof.observedVenues,[]);
});
test("missing, malformed, future and non-live values fail closed",()=>{
 assert.equal(parsePublicDatasetEvidence([],now).rawAndFeatureRows.value,null);
 const inflated=rows.map(r=>r.component_id==="clickhouse"?{...r,truth:"999999999999999999999999 active rows across raw/feature tables"}:r);
 assert.equal(parsePublicDatasetEvidence(inflated,now).rawAndFeatureRows.value,null);
 const fake=rows.map(r=>r.component_id==="outcome-core"?{...r,implementation_state:"IMPLEMENTED"}:r);
 assert.equal(parsePublicDatasetEvidence(fake,now).decisionRecords.value,null);
 const future=rows.map(r=>({...r,updated_at:"2027-01-01T00:00:00Z"}));
 assert.equal(parsePublicDatasetEvidence(future,now).rawAndFeatureRows.value,null);
});
test("public observatory never queries private flywheel or exposes raw user data",()=>{
 const hook=readFileSync("src/data/intelligence/use-public-dataset-proof.ts","utf8");
 const page=readFileSync("src/routes/data.tsx","utf8");
 const home=readFileSync("src/routes/index.tsx","utf8");
 const nav=readFileSync("src/components/public/public-nav.tsx","utf8");
 assert.match(hook,/\/veto_data_core_catalog\?select=/);
 assert.match(hook,/fetchPublicReadModelRows/);
 assert.match(hook,/historicalEvidence/);
 assert.match(hook,/veto-last-observed-data\.json/);
 assert.doesNotMatch(hook,/\.from\("veto_dataset_flywheel_status"\)/);
 assert.doesNotMatch(hook,/service_role|serviceRoleKey|private.*select/);
 assert.match(page,/createFileRoute\("\/data"\)/);
 assert.match(home,/<PublicDataEvidence\s*\/>/);
 assert.match(home,/<PublicResearchExperience\s*\/>/);
 assert.match(home,/<PublicMarketPulse\s*\/>/);
 assert.match(nav,/to:\s*"\/data"/);
 assert.doesNotMatch(home,/V78 · EXPLAINABLE GATE/);
});

test("bundled outage fallback has verifiable UTC time and cannot be promoted to current",()=>{
 const snapshot=JSON.parse(readFileSync("public/intelligence/veto-last-observed-data.json","utf8"));
 assert.equal(snapshot.schemaVersion,1);
 const asOf=Date.parse(snapshot.capturedAt);
 assert.ok(Number.isFinite(asOf));
 assert.ok(asOf<=Date.now());
 assert.equal(snapshot.rows.length,3);
 const proof=parsePublicDatasetEvidence(snapshot.rows,asOf);
 assert.ok(proof.rawAndFeatureRows.value>0);
 const hook=readFileSync("src/data/intelligence/use-public-dataset-proof.ts","utf8");
 assert.match(hook,/status: metric\.value === null \? "UNAVAILABLE" : "STALE"/);
 assert.match(hook,/liveSucceeded/);
});
