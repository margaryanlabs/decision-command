import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256,validateHeader,verifySegment} from "../scripts/veto-charts-v118-checkpoint.mjs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const table=read("supabase/migrations/20261110201000_veto_charts_v118_public_hash_export.sql");
const script=read("scripts/veto-charts-v118-checkpoint.mjs");
const first=read("docs/charts-release/v117-public-chain-checkpoint-20261110.json");
const HEX=(letter)=>letter.repeat(64);
const runId=JSON.parse(first).runs[0].run_id;
const row=(seq,prev,hash)=>({
  run_id:runId,seq,strategy:"BASELINE_DCA",symbol:"BTC",
  event_slot:"2026-11-10T19:00:00+00:00",
  event_hash:hash,previous_hash:prev,
  execution_policy_hash:HEX("c"),evaluator_source_tag:"e4502f767cdf",
});
test("V118 chain checks exact event ordering and the prior external anchor",()=>{
 const head=row(3,HEX("b"),HEX("d"));
 const segment=[row(1,HEX("0"),HEX("a")),row(2,HEX("a"),HEX("b")),head];
 assert.deepEqual(verifySegment({seq:0,hash:HEX("0")},segment,head),
   {seq:3,hash:HEX("d")});
 assert.throws(()=>verifySegment({seq:0,hash:HEX("0")},[segment[1],segment[2]],head),
   /MISSING_OR_DUPLICATE_CHAIN_SEQUENCE/);
 assert.throws(()=>verifySegment({seq:0,hash:HEX("0")},[segment[0],row(2,HEX("a"),HEX("f")),head],head),
   /BROKEN_CHAIN_LINK/);
 assert.throws(()=>verifySegment({seq:2,hash:HEX("b")},[head],
   {...head,event_hash:HEX("e")}),/HEAD_CHANGED_DURING_EXPORT/);
});
test("V118 rejects source labels, malformed hashes and wrong run IDs",()=>{
 const record=row(1,HEX("0"),HEX("a"));
 assert.equal(validateHeader(record).seq,1);
 assert.throws(()=>validateHeader({...record,event_hash:"x"}));
 assert.throws(()=>validateHeader({...record,seq:NaN}));
 assert.throws(()=>validateHeader({...record,run_id:"private-key"}));
 assert.throws(()=>validateHeader({...record,evaluator_source_tag:"large-secret"}));
 assert.match(sha256("public-paper-proof"),/^[a-f0-9]{64}$/);
});
test("V118 sanitized RLS mirror never exports private runs or raw payload",()=>{
 assert.match(table,/CREATE TABLE IF NOT EXISTS public\.veto_chart_paper_public_hashes/);
 assert.match(table,/ENABLE ROW LEVEL SECURITY/);
 assert.match(table,/GRANT SELECT ON TABLE public\.veto_chart_paper_public_hashes TO anon,authenticated/);
 assert.match(table,/FOR SELECT TO anon,authenticated USING \(true\)/);
 assert.match(table,/WHERE id=NEW\.run_id AND public_observer=true/);
 assert.match(table,/WHERE r\.public_observer=true/);
 assert.match(table,/WITH \(security_invoker=true\)/);
 assert.doesNotMatch(table,/GRANT (?:INSERT|UPDATE|DELETE|ALL) ON TABLE public\.veto_chart_paper_public_hashes TO anon/i);
 assert.doesNotMatch(table,/\bpayload jsonb\b/i);
});
test("V118 exporter fails closed on absent, rewritten or skipped public hash history",()=>{
 assert.match(script,/PRIOR_EXTERNAL_ANCHOR_REWRITTEN/);
 assert.match(script,/PRIOR_EXTERNAL_ANCHOR_MISSING_FROM_DATABASE/);
 assert.match(script,/MISSING_PUBLIC_CHAIN_EVENTS/);
 assert.match(script,/PREVIOUS_PUBLIC_RUN_SUPPRESSED/);
 assert.match(script,/PREVIOUS_MANIFEST_TAMPERED/);
 assert.match(script,/GITHUB_API_/);
 assert.match(script,/MAX_EVENTS_PER_RUN=25000/);
 assert.match(script,/TOO_MANY_EVENTS_FOR_SINGLE_CHECKPOINT/);
 assert.match(script,/MISSING_VETO_SUPABASE_ANON_KEY/);
 assert.doesNotMatch(script,/SERVICE_ROLE|service_role.*key|privateKey|password.*=\s*["']/i);
});
test("V118 never claims independent immutable audit, profits, or live trading approval",()=>{
 assert.match(script,/external_immutable_archive_verified:false/);
 assert.match(script,/eligible_for_real_trading:false/);
 assert.match(script,/Hash headers only; raw event payloads remain in Supabase/);
 assert.match(script,/GitHub commits may be rewritten/);
});
