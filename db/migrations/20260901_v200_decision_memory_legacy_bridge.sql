-- Preserve the earlier user-scoped cloud decision-memory contract under a stable,
-- explicit name before V201 reuses public.veto_decision_memory for descriptive
-- historical-analogue memory.

do $bridge$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='veto_decision_memory' and column_name='user_id'
  ) and to_regclass('public.veto_user_decision_memory') is null then
    alter table public.veto_decision_memory rename to veto_user_decision_memory;
  end if;
end $bridge$;
