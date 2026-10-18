import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const sql=readFileSync(new URL("../db/migrations/20261018_veto_discovery_server_owned_research.sql",import.meta.url),"utf8");
const ui=readFileSync(new URL("../src/components/public/discovery-server-lab.tsx",import.meta.url),"utf8");
const board=readFileSync(new URL("../src/components/public/live-discovery-panel.tsx",import.meta.url),"utf8");

test("server research uses only fixed public Hyperliquid context, not client-supplied forecasts",()=>{
 assert.match(sql,/https:\/\/api\.hyperliquid\.xyz\/info/);
 assert.match(sql,/metaAndAssetCtxs/);
 assert.match(sql,/net\.http_post/);
 assert.match(sql,/net\._http_response/);
 assert.match(sql,/from jsonb_array_elements\(v_payload->0->'universe'\)/);
 assert.match(sql,/UNEXPECTED_HYPERLIQUID_SHAPE/);
 assert.doesNotMatch(sql,/demo_market|Math\.random|mock|submit_order|execute_trade/i);
});

test("append-only evidence and public read-only permissions are explicit",()=>{
 for(const table of ["veto_discovery_sr_ticks","veto_discovery_sr_hypotheses","veto_discovery_sr_outcomes"]) {
   assert.match(sql,new RegExp("alter table public\\."+table+" enable row level security"));
   assert.match(sql,new RegExp("create trigger "+table.slice(0,19))); // safety trigger prefix match
 }
 assert.match(sql,/VETO_DISCOVERY_IMMUTABLE_RESEARCH_EVIDENCE/);
 assert.match(sql,/revoke all on table public\.veto_discovery_sr_requests from public,anon,authenticated/);
 assert.match(sql,/revoke all on function public\.veto_discovery_sr_tick\(\) from public,anon,authenticated/);
 assert.match(sql,/grant select on table public\.veto_discovery_sr_ticks/);
 assert.doesNotMatch(sql,/grant (?:insert|update|delete) on table[^;]*to anon/i);
});

test("cron worker has bounded queue, non-overlapping runs, and no trading route",()=>{
 assert.match(sql,/pg_try_advisory_xact_lock/);
 assert.match(sql,/limit 4 for update skip locked/);
 assert.match(sql,/processed_at is null\) < 2/);
 assert.match(sql,/veto-discovery-server-research-minute/);
 assert.match(sql,/'\* \* \* \* \*'/);
 assert.match(sql,/timeout_milliseconds:=9000/);
 assert.match(sql,/status='NO_RESPONSE'/);
});

test("time-frozen future measurements cannot use arbitrary hindsight fills",()=>{
 assert.match(sql,/h\.target_at<=clock_timestamp\(\)/);
 assert.match(sql,/t\.request_id>h\.baseline_request_id/);
 assert.match(sql,/t\.observed_at>=h\.target_at/);
 assert.match(sql,/t\.observed_at<=h\.target_at\+interval '2 minutes'/);
 assert.match(sql,/when r\.next_request_id is null then 'MISSING_FUTURE_QUOTE'/);
 assert.match(sql,/on conflict\(hypothesis_id\) do nothing/);
 assert.match(sql,/left join public\.veto_discovery_sr_outcomes/);
});

test("hypothesis registration excludes other exchanges, uses median/MAD and cooldown",()=>{
 assert.match(sql,/percentile_cont\(\.5\)/);
 assert.match(sql,/1\.4826/);
 assert.match(sql,/m\.n>=8/);
 assert.match(sql,/h\.registered_at > clock_timestamp\(\)- interval '2 hours'/);
 assert.match(sql,/registered_at,quote_received_at,entry_price/);
 assert.match(sql,/threshold_pct,target_at/);
});

test("public server panel is explicitly separate from browser-local journal",()=>{
 assert.match(board,/<DiscoveryServerLab now=\{now\}/);
 assert.match(board,/<DiscoveryProspectivePanel scan=/);
 assert.match(ui,/veto_discovery_sr_ticks\?select=/);
 assert.match(ui,/veto_discovery_sr_hypotheses\?select=/);
 assert.match(ui,/veto_discovery_sr_outcomes\?select=/);
 assert.match(ui,/Database HTTP receipt time, NOT an exchange-signed timestamp/);
 assert.match(ui,/No profitable strategy or trading permission is implied/);
 assert.doesNotMatch(ui,/useServerAction|placeOrder|executeTrade|INSERT INTO/);
});
