-- Performance hardening verified against the Supabase Pro production project.
-- These changes preserve authorization semantics while removing advisor WARNs.

-- The pre-V201 user-memory table rename preserved this legacy index name; the stable
-- user-memory migration creates the canonical replacement later in filename order.
drop index if exists public.veto_decision_memory_user_created_idx;

-- Avoid evaluating auth.uid() once per row. The owner predicate is otherwise identical.
drop policy if exists personal_trade_observations_owner_select on veto.personal_trade_observations;
create policy personal_trade_observations_owner_select on veto.personal_trade_observations
for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists personal_edge_segments_owner_select on veto.personal_edge_segments;
create policy personal_edge_segments_owner_select on veto.personal_edge_segments
for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists personal_risk_assessments_owner_select on veto.personal_risk_assessments;
create policy personal_risk_assessments_owner_select on veto.personal_risk_assessments
for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists personal_edge_shadow_runs_owner_select on veto.personal_edge_shadow_runs;
create policy personal_edge_shadow_runs_owner_select on veto.personal_edge_shadow_runs
for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists personal_edge_shadow_performance_owner_select on veto.personal_edge_shadow_performance;
create policy personal_edge_shadow_performance_owner_select on veto.personal_edge_shadow_performance
for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists veto_fio_workspace_owner_read on public.veto_fio_workspace_latest;
create policy veto_fio_workspace_owner_read on public.veto_fio_workspace_latest
for select to authenticated using ((select auth.uid()) = user_id);

-- The later public-read policy already covers authenticated users, so the older
-- authenticated-only policy is redundant and causes multiple-permissive-policy warnings.
drop policy if exists "authenticated can read research candidate projection"
  on public.veto_research_candidate_projection;

-- V189 introduced runtime_read_write with the same role, command and predicates as the
-- older runtime_all policy. Keep the later canonical policy only.
drop policy if exists runtime_all on veto.regime_snapshots;
