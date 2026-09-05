-- Stabilize the user-scoped cloud memory contract independently from V201 descriptive memory.
-- This migration is intentionally idempotent for databases that already passed through
-- the earlier legacy bridge during the Supabase Pro rollout.

do $bridge$
begin
  if to_regclass('public.veto_user_decision_memory') is null
     and to_regclass('public.legacy_veto_decision_memory_user_cloud') is not null then
    alter table public.legacy_veto_decision_memory_user_cloud rename to veto_user_decision_memory;
  end if;
end $bridge$;

alter table if exists public.veto_user_decision_memory enable row level security;
-- Renames preserve existing ACLs, so reset both browser roles before granting only the
-- CRUD surface required by the owner-scoped client. Never leave TRUNCATE/REFERENCES/TRIGGER.
revoke all on public.veto_user_decision_memory from anon, authenticated;
grant select, insert, update, delete on public.veto_user_decision_memory to authenticated;

drop policy if exists veto_decision_memory_select_own on public.veto_user_decision_memory;
drop policy if exists veto_decision_memory_insert_own on public.veto_user_decision_memory;
drop policy if exists veto_decision_memory_update_own on public.veto_user_decision_memory;
drop policy if exists veto_decision_memory_delete_own on public.veto_user_decision_memory;
drop policy if exists veto_user_decision_memory_select_own on public.veto_user_decision_memory;
drop policy if exists veto_user_decision_memory_insert_own on public.veto_user_decision_memory;
drop policy if exists veto_user_decision_memory_update_own on public.veto_user_decision_memory;
drop policy if exists veto_user_decision_memory_delete_own on public.veto_user_decision_memory;

create policy veto_user_decision_memory_select_own on public.veto_user_decision_memory
for select to authenticated using (user_id = (select auth.uid()));
create policy veto_user_decision_memory_insert_own on public.veto_user_decision_memory
for insert to authenticated with check (user_id = (select auth.uid()));
create policy veto_user_decision_memory_update_own on public.veto_user_decision_memory
for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy veto_user_decision_memory_delete_own on public.veto_user_decision_memory
for delete to authenticated using (user_id = (select auth.uid()));

create index if not exists veto_user_decision_memory_user_created_idx
  on public.veto_user_decision_memory(user_id, created_at desc);
