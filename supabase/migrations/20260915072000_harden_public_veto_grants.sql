-- Harden VETO public surface to least privilege.
-- Runtime/system read models are browser-readable but must never expose mutation,
-- TRUNCATE, trigger or reference authority to anon/authenticated roles.
-- User-owned tables retain authenticated row CRUD and continue to rely on their
-- existing owner-scoped RLS policies.

begin;

revoke all privileges on table public.veto_champion_switch_latest from anon, authenticated;
grant select on table public.veto_champion_switch_latest to anon, authenticated;

revoke all privileges on table public.veto_cross_asset_context_latest from anon, authenticated;
grant select on table public.veto_cross_asset_context_latest to anon, authenticated;

revoke all privileges on table public.veto_research_candidate_projection from anon, authenticated;
grant select on table public.veto_research_candidate_projection to anon, authenticated;

revoke all privileges on table public.veto_research_champion_latest from anon, authenticated;
grant select on table public.veto_research_champion_latest to anon, authenticated;

revoke all privileges on table public.veto_runtime_health_latest from anon, authenticated;
grant select on table public.veto_runtime_health_latest to anon, authenticated;

revoke all privileges on table public.veto_connections from anon, authenticated;
grant select, insert, update, delete on table public.veto_connections to authenticated;

revoke all privileges on table public.veto_profiles from anon, authenticated;
grant select, insert, update, delete on table public.veto_profiles to authenticated;

revoke all privileges on table public.veto_user_settings from anon, authenticated;
grant select, insert, update, delete on table public.veto_user_settings to authenticated;

revoke all privileges on table public.veto_user_decision_memory from anon, authenticated;
grant select, insert, update, delete on table public.veto_user_decision_memory to authenticated;

commit;
