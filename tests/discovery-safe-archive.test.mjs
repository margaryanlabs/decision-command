import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
const sql = readFileSync(new URL("../db/migrations/20261018_veto_evidence_archive_copy_only.sql", import.meta.url), "utf8");
const ui = readFileSync(new URL("../src/components/public/discovery-archive-panel.tsx", import.meta.url), "utf8");
const parent = readFileSync(new URL("../src/components/public/discovery-server-lab.tsx", import.meta.url), "utf8");
test("full fidelity archive records every source field",()=>{
 for(const field of ["t.symbol","t.observed_at","t.price","t.change24h_pct","t.volume24h_usd","t.oi_usd","t.funding","t.source"]){
   assert.ok(sql.includes(field),field);
 }
 assert.match(sql,/jsonb_agg/);
 assert.match(sql,/order by t.symbol/);
 assert.match(sql,/v_request.status<>'INGESTED'/);
});
test("immutable sealed source copies are SHA-256 checked against originals",()=>{
 assert.match(sql,/pg_catalog.sha256/);
 assert.match(sql,/b.full_payload=v_data/);
 assert.match(sql,/b.row_count=v_rows/);
 assert.match(sql,/b.payload_sha256=pg_catalog.encode/);
 assert.match(sql,/VETO_ARCHIVE_RESTORED_COPY_FAILED/);
 assert.match(sql,/VETO_ARCHIVE_PUBLIC_RECEIPT_MISMATCH/);
 assert.match(sql,/veto_discovery_sr_archived_bundle_immutable/);
 assert.match(sql,/veto_discovery_sr_archived_receipt_immutable/);
});
test("archive mode preserves raw ticks and limits batch sizes",()=>{
 assert.match(sql,/row_count>=8 and row_count<=500/);
 assert.match(sql,/source_rows_retained boolean not null default true/);
 assert.match(sql,/original_preserved boolean not null default true/);
 assert.doesNotMatch(sql,/delete from public.veto_discovery_sr_ticks/i);
 assert.doesNotMatch(sql,/drop table public.veto_discovery_sr_ticks/i);
});
test("private bundles are not exposed; public can read only audit metadata",()=>{
 assert.match(sql,/revoke all on public.veto_discovery_sr_archive_bundles from public,anon,authenticated/);
 assert.match(sql,/grant select on public.veto_discovery_sr_archive_receipts to anon,authenticated/);
 assert.match(sql,/revoke all on function public.veto_discovery_sr_archive_one\(bigint\) from public,anon,authenticated/);
});
test("bounded cron archives only batches at least seven days old",()=>{
 assert.match(sql,/veto-discovery-safe-bundle-15min/);
 assert.match(sql,/queued_at<clock_timestamp\(\)-interval '7 days'/);
 assert.match(sql,/queued_at>clock_timestamp\(\)-interval '65 minutes'/);
 assert.match(sql,/limit 200/);
 assert.match(sql,/pg_try_advisory_xact_lock/);
});
test("public interface does not imply savings before deletion",()=>{
 assert.match(parent,/<DiscoveryArchivePanel \/>/);
 assert.match(ui,/veto_discovery_sr_archive_receipts\?select=/);
 assert.match(ui,/does not reduce database size yet/);
 assert.match(ui,/SHA-256/);
});
