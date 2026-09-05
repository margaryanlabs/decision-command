-- Preserve the earlier user-scoped cloud decision-memory table before V201 reuses
-- public.veto_decision_memory for the descriptive historical-analogue memory model.

do $bridge$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='veto_decision_memory' and column_name='user_id'
  ) and to_regclass('public.legacy_veto_decision_memory_user_cloud') is null then
    alter table public.veto_decision_memory rename to legacy_veto_decision_memory_user_cloud;
  end if;
end $bridge$;
