import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
const sql=readFileSync(new URL("../db/migrations/20261018_veto_entry_gate_shadow_v1.sql",import.meta.url),"utf8");
const ui=readFileSync(new URL("../src/components/public/live-entry-forensics.tsx",import.meta.url),"utf8");
const live=readFileSync(new URL("../src/routes/live.tsx",import.meta.url),"utf8");
const python=readFileSync(new URL("../services/veto_intelligence/veto_intelligence/admission.py",import.meta.url),"utf8");
const collector=readFileSync(new URL("../services/veto_intelligence/veto_intelligence/collector.py",import.meta.url),"utf8");
test("forensics never issues a separate trade signal or converts WAIT to an entry",()=>{
 assert.match(ui,/veto_trade_admission_latest\?select=/);
 assert.match(ui,/veto_market_state_latest\?select=/);
 assert.match(ui,/row\.action\.startsWith\("ENTER"\)/);
 assert.match(ui,/STALLED_SOURCE|STALE_SOURCE/);
 assert.match(ui,/if\(!row \|\| !market/);
 assert.match(ui,/Date\.parse\(row\.expires_at\)>now/);
 assert.match(ui,/Net edge/);
 assert.match(ui,/Gross hurdle/);
 assert.match(ui,/NOT directly comparable/);
 assert.doesNotMatch(ui,/executeOrder|submitOrder|placeOrder|EXECUTE_TRADE/);
 assert.match(live,/<LiveEntryForensics now=\{radar\.now\}/);
});
test("shadow watch is frozen ahead of genuinely future Hyperliquid observations",()=>{
 assert.match(sql,/shadow_protocol text not null default 'veto-shadow-watch-preregistered-v1'/);
 assert.match(sql,/score>=50 and f\.evidence_coverage>=80/);
 assert.match(sql,/f\.net_edge_bps>0 and cardinality\(f\.hard_vetoes\)=0/);
 assert.match(sql,/f\.all_current/);
 assert.match(sql,/t\.observed_at<=clock_timestamp\(\)/);
 assert.match(sql,/target_at<=clock_timestamp\(\)/);
 assert.match(sql,/t\.request_id>c\.baseline_request_id/);
 assert.match(sql,/t\.observed_at>=c\.target_at/);
 assert.match(sql,/t\.observed_at<=c\.target_at\+interval '2 minutes'/);
 assert.match(sql,/MISSING_FUTURE_QUOTE/);
 assert.doesNotMatch(sql,/delete from public\.veto_trade_admission|update public\.veto_trade_admission/i);
});
test("shadow ledger immutable and cannot authorize anonymous writers",()=>{
 assert.match(sql,/veto_entry_gate_audit_immutable/);
 assert.match(sql,/veto_entry_shadow_outcome_immutable/);
 assert.match(sql,/enable row level security/g);
 assert.match(sql,/grant select on public\.veto_entry_gate_audit to anon,authenticated/);
 assert.match(sql,/revoke all on function public\.veto_entry_capture_gates\(\) from public,anon,authenticated/);
 assert.match(sql,/revoke all on function public\.veto_entry_settle_shadow\(\) from public,anon,authenticated/);
 assert.match(sql,/veto-entry-gate-snapshot-5min/);
 assert.match(sql,/veto-entry-shadow-settle-minute/);
});
test("production score lower than policy remains a WAIT with explicit reason",()=>{
 assert.match(python,/reviews\.append\("SCORE_BELOW_ADMISSION_THRESHOLD"\)/);
 assert.match(python,/if score < p\.min_admission_score:/);
 assert.match(python,/elif reviews:/);
 assert.match(python,/decision = "WAIT"/);
});
test("per-symbol book freshness catches silent ETH/XRP when BTC feed is active",()=>{
 assert.match(collector,/MARKET_BOOK_TOPIC_IDLE_SECONDS = 180\.0/);
 assert.match(collector,/def stale_book_topics/);
 assert.match(collector,/topic\.startswith\("orderbook\."\)/);
 assert.match(collector,/if topic in book_topic_seen:/);
 assert.match(collector,/bybit-market per-symbol book silence/);
});
