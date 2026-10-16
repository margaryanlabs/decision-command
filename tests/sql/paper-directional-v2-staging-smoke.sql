-- VETO / Directional SQL Paper Lab V2 — staging-only smoke checks.
-- Prerequisite: apply db/migrations/20261016_veto_paper_directional_short_v1.sql
-- on a disposable clone. Run as an operator role with catalog read access.
-- Pure read-only transaction. DO NOT use to initialize or fund a Paper Agent.
begin transaction read only;
do $stage_checks$
declare
  v_invalid_legacy bigint;
  v_invalid_v2 bigint;
begin
  if not exists (
     select 1 from information_schema.columns
      where table_schema='veto' and table_name='paper_lab_runs'
        and column_name='engine_version' and column_default like '%LEGACY%'
  ) then raise exception 'DIRECTIONAL_MIGRATION_MISSING_ENGINE_DEFAULT'; end if;
  if not exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public'
      and p.proname='veto_paper_lab_worker_tick_directional'
      and pg_get_function_arguments(p.oid) like '%p_run_id uuid%'
  ) then raise exception 'V2_WORKER_MISSING'; end if;
  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='veto_paper_lab_worker_tick'
  ) then raise exception 'LEGACY_WORKER_WAS_REMOVED'; end if;
  if has_function_privilege('anon',
      'public.veto_paper_lab_worker_tick_directional(uuid,numeric,numeric,numeric)',
      'EXECUTE')
    or has_function_privilege('authenticated',
      'public.veto_paper_lab_worker_tick_directional(uuid,numeric,numeric,numeric)',
      'EXECUTE')
  then raise exception 'V2_WORKER_EXPOSED_TO_BROWSER'; end if;
  if not has_function_privilege('service_role',
      'public.veto_paper_lab_worker_tick_directional(uuid,numeric,numeric,numeric)',
      'EXECUTE')
  then raise exception 'V2_WORKER_NOT_SERVER_ONLY'; end if;
  if has_function_privilege('anon',
      'public.veto_paper_lab_worker_l2_gate_v2(uuid,text,numeric,bigint,numeric,numeric,numeric,numeric,numeric,text)',
      'EXECUTE')
    or has_function_privilege('authenticated',
      'public.veto_paper_lab_worker_l2_gate_v2(uuid,text,numeric,bigint,numeric,numeric,numeric,numeric,numeric,text)',
      'EXECUTE')
  then raise exception 'V2_L2_PREFLIGHT_EXPOSED_TO_BROWSER'; end if;
  if not exists (
    select 1 from pg_trigger t
    where t.tgrelid='veto.paper_lab_runs'::regclass and not t.tgisinternal
      and t.tgname='paper_lab_legacy_side_sync'
  ) then raise exception 'LEGACY_POSITION_SIDE_NOT_SYNCHRONIZED'; end if;
  if not exists (
    select 1 from pg_trigger t
    where t.tgrelid='veto.paper_forward_studies'::regclass and not t.tgisinternal
      and t.tgname='paper_forward_guard_direction'
  ) then raise exception 'SHORT_FORWARD_PROOF_NOT_BLOCKED'; end if;

  select count(*) into v_invalid_legacy
  from veto.paper_lab_runs r
  where r.engine_version='LEGACY'
    and (r.direction_mode<>'LONG_ONLY'
      or (r.qty>0 and r.position_side<>'LONG')
      or (r.qty=0 and r.position_side<>'FLAT'));
  if v_invalid_legacy>0 then
    raise exception 'LEGACY_PAPER_RUNS_MUTATED: %',v_invalid_legacy;
  end if;

  select count(*) into v_invalid_v2
  from veto.paper_lab_runs r
  where r.engine_version='DIRECTIONAL_V2' and
    ((r.qty=0 and r.position_side<>'FLAT') or
     (r.qty>0 and r.position_side='FLAT') or
     (r.position_side='SHORT' and r.short_margin_usd<=0) or
     (r.position_side<>'SHORT' and r.short_margin_usd<>0));
  if v_invalid_v2>0 then
    raise exception 'DIRECTIONAL_POSITION_LEDGER_INCONSISTENT: %',v_invalid_v2;
  end if;
end
$stage_checks$;
rollback;
