-- Production hardening discovered and verified during the Supabase Pro migration.

alter table veto.admission_replay_snapshots enable row level security;
revoke all on veto.admission_replay_snapshots from public, anon, authenticated;
do $runtime$
begin
  if exists(select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    drop policy if exists runtime_all on veto.admission_replay_snapshots;
    create policy runtime_all on veto.admission_replay_snapshots for all to veto_intelligence_runtime using(true) with check(true);
  end if;
end $runtime$;

revoke all on function veto.capture_autonomy_paper_evidence() from public, anon, authenticated;
revoke all on function veto.refresh_fio_workspace_outcomes(uuid) from public, anon, authenticated;
revoke all on function veto.sync_champion_switch_projection() from public, anon, authenticated;
revoke all on function veto.sync_fio_workspace_from_assessment() from public, anon, authenticated;
revoke all on function veto.sync_fio_workspace_from_mission() from public, anon, authenticated;
revoke all on function veto.sync_fio_workspace_from_outcome() from public, anon, authenticated;
revoke all on function veto.sync_research_champion_projection() from public, anon, authenticated;
revoke all on function veto.sync_runtime_health_projection() from public, anon, authenticated;
do $runtime$
begin
  if exists(select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant execute on function veto.capture_autonomy_paper_evidence() to veto_intelligence_runtime;
    grant execute on function veto.refresh_fio_workspace_outcomes(uuid) to veto_intelligence_runtime;
    grant execute on function veto.sync_champion_switch_projection() to veto_intelligence_runtime;
    grant execute on function veto.sync_fio_workspace_from_assessment() to veto_intelligence_runtime;
    grant execute on function veto.sync_fio_workspace_from_mission() to veto_intelligence_runtime;
    grant execute on function veto.sync_fio_workspace_from_outcome() to veto_intelligence_runtime;
    grant execute on function veto.sync_research_champion_projection() to veto_intelligence_runtime;
    grant execute on function veto.sync_runtime_health_projection() to veto_intelligence_runtime;
  end if;
end $runtime$;

alter function veto.prevent_locked_pilot_terms_change() set search_path = veto, public, pg_temp;
