-- Forward Paper 014: runtime RLS fix for the existing dedicated veto_worker DB role.
--
-- Live incident: VETO Railway worker connected successfully but its
-- research_forward_runs SELECT yielded zero rows for a precommitted BTC run.
-- The role veto_worker has SELECT/UPDATE/INSERT table grants, but does not
-- BYPASSRLS; research tables had RLS ENABLED and no policies.
--
-- Give only the existing trusted server DB role the precise DML needed.
-- No browser, anon or authenticated role gets any table access.
-- Immutable observation/fill/equity triggers still block UPDATE/DELETE.
-- No role can grant live trading authority via this migration.

do $$
begin
  if not exists(select 1 from pg_roles where rolname='veto_worker') then
    raise exception 'VETO_WORKER_ROLE_NOT_FOUND';
  end if;
end;
$$;

create policy research_forward_runs_worker_select
  on veto.research_forward_runs
  for select to veto_worker using(true);
create policy research_forward_runs_worker_update
  on veto.research_forward_runs
  for update to veto_worker using(true) with check(true);

create policy research_forward_models_worker_select
  on veto.research_forward_models
  for select to veto_worker using(true);
create policy research_forward_models_worker_update
  on veto.research_forward_models
  for update to veto_worker using(true) with check(true);

create policy research_forward_observations_worker_select
  on veto.research_forward_observations
  for select to veto_worker using(true);
create policy research_forward_observations_worker_insert
  on veto.research_forward_observations
  for insert to veto_worker with check(true);

create policy research_forward_fills_worker_select
  on veto.research_forward_fills
  for select to veto_worker using(true);
create policy research_forward_fills_worker_insert
  on veto.research_forward_fills
  for insert to veto_worker with check(true);

create policy research_forward_equity_worker_select
  on veto.research_forward_equity_points
  for select to veto_worker using(true);
create policy research_forward_equity_worker_insert
  on veto.research_forward_equity_points
  for insert to veto_worker with check(true);

comment on table veto.research_forward_runs is
'Private, pre-registered research-forward virtual experiments. VETO worker role only; no user or exchange execution authority.';
