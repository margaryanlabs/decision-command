-- P0 research database health / explain-based mitigation 2026-10-11.
-- Existing H021 cron was scanning historical kind+symbol indexes and filtering
-- created_at at the heap for EVERY minute's 115sec prospective window.
-- This partial index matches exact frozen protocol predicate and ordering.
-- It DOES NOT change the research clock, protocol, controls, RLS, or outcomes.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '75s';
create index if not exists veto_h021_capture_created_partial_idx
on public.veto_live_decision_history(created_at asc)
where event_kind='DECISION_CHANGED'
  and symbol in ('BTC','ETH','SOL');
commit;
-- EXPLAIN SELECT proof_id FROM public.veto_live_decision_history
-- WHERE event_kind='DECISION_CHANGED' AND symbol in ('BTC','ETH','SOL')
-- AND created_at>=now()-interval '115 seconds'
-- AND created_at<=now()-interval '15 seconds'
-- ORDER BY created_at ASC LIMIT 120;
