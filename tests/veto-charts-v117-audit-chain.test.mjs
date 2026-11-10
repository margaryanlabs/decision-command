import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const migration=read("supabase/migrations/20261110192000_veto_chart_paper_v117_audit_chain.sql");
const ui=read("src/components/charts/veto-charts-v117-audit.tsx");
const parent=read("src/components/charts/veto-charts-v115-evidence.tsx");
const checkpoint=JSON.parse(read("docs/charts-release/v117-public-chain-checkpoint-20261110.json"));

test("V117 hashes new events at insert-time; no fake retroactive certification",()=>{
 assert.match(migration,/AFTER INSERT[\s\S]*public\.veto_chart_paper_ticks FOR EACH ROW/);
 assert.match(migration,/AFTER INSERT[\s\S]*public\.veto_chart_paper_fills FOR EACH ROW/);
 assert.match(migration,/IF TG_OP<>'INSERT'/);
 assert.match(migration,/to_jsonb\(NEW\)/);
 assert.match(migration,/pg_catalog\.sha256/);
 assert.match(migration,/pg_catalog\.pg_get_functiondef/);
 assert.match(migration,/pg_catalog\.pg_advisory_xact_lock/);
 assert.doesNotMatch(migration,/INSERT INTO public\.veto_chart_paper_ticks|UPDATE public\.veto_chart_paper_agents/);
 assert.match(migration,/'historical_events_backfilled',false/);
});
test("Audit table is privately readable only through owner scoped read-only RPC",()=>{
 assert.match(migration,/ENABLE ROW LEVEL SECURITY/);
 assert.match(migration,/REVOKE ALL ON TABLE public\.veto_chart_paper_audit_chain FROM PUBLIC,anon,authenticated/);
 assert.match(migration,/SET search_path='' SET TimeZone='UTC'/);
 assert.match(migration,/IF v_uid IS NULL THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'/);
 assert.match(migration,/owner_user_id=v_uid AND public_observer=false/);
 assert.match(migration,/PAPER_RUN_NOT_FOUND/);
 assert.match(migration,/REVOKE ALL ON FUNCTION public\.veto_chart_paper_audit_status\(uuid\)/);
 assert.match(migration,/GRANT EXECUTE ON FUNCTION public\.veto_chart_paper_audit_status\(uuid\)[\s\S]*TO authenticated/);
});
test("Every hash link and source payload is verified; no independent immutable claims",()=>{
 assert.match(migration,/lag\(a\.seq\) OVER/);
 assert.match(migration,/lag\(a\.event_hash\) OVER/);
 assert.match(migration,/a\.previous_hash=coalesce\(a\.actual_previous_hash,repeat\('0',64\)\)/);
 assert.match(migration,/a\.seq=coalesce\(a\.previous_seq\+1,1\)/);
 assert.match(migration,/to_jsonb\(t\)=a\.payload/);
 assert.match(migration,/to_jsonb\(f\)=a\.payload/);
 assert.match(migration,/'external_immutable_archive_verified',false/);
 assert.match(migration,/'eligible_for_real_trading',false/);
});
test("V117 is displayed for owner/public evidence and still disables real execution",()=>{
 assert.match(parent,/VetoChartsPaperAudit/);
 assert.match(parent,/publicObserver=\{publicObserver\}/);
 assert.match(ui,/data-v117-audit/);
 assert.match(ui,/veto_chart_paper_audit_status/);
 assert.match(ui,/!\/\^\[a-f0-9\]\{64\}\$\//);
 assert.match(ui,/Владелец базы/);
 assert.match(ui,/Real Trading/);
 assert.doesNotMatch(ui,/sendOrder|privateKey|apiSecret/);
});
test("GitHub checkpoint is public-only and explicitly not immutable",()=>{
 assert.equal(checkpoint.type,"VETO_PUBLIC_PAPER_HASH_CHECKPOINT");
 assert.match(checkpoint.provenance_note,/NOT independent immutable/);
 assert.equal(checkpoint.runs.length,3);
 assert.ok(checkpoint.runs.every(x=>/^[0-9a-f]{64}$/.test(x.head_sha256)));
 assert.ok(checkpoint.runs.every(x=>/^[0-9a-f]{64}$/.test(x.execution_policy_sha256)));
 assert.ok(checkpoint.runs.every(x=>x.head_sequence>0));
 assert.ok(checkpoint.runs.every(x=>["BASELINE_DCA","MOMENTUM","VETO_GUARDED"].includes(x.strategy)));
});
