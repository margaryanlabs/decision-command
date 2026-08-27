-- V124: Prevent hindsight editing of pilot success criteria.
-- Criteria and requested scope may be configured during setup, then explicitly locked.

alter table veto.pilot_workspaces
  add column if not exists commercial_terms_locked_at timestamptz,
  add column if not exists commercial_terms_locked_by uuid;

create or replace function veto.prevent_locked_pilot_terms_change()
returns trigger
language plpgsql
as $$
begin
  if old.commercial_terms_locked_at is not null then
    if new.success_criteria is distinct from old.success_criteria
       or new.requested_scope is distinct from old.requested_scope then
      raise exception 'pilot commercial terms are locked and cannot be changed after evidence review begins';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists pilot_terms_lock_guard on veto.pilot_workspaces;
create trigger pilot_terms_lock_guard
before update of success_criteria,requested_scope on veto.pilot_workspaces
for each row execute function veto.prevent_locked_pilot_terms_change();

create or replace function public.veto_lock_current_pilot_commercial_terms()
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  uid uuid := auth.uid();
  wid uuid;
begin
  if uid is null then raise exception 'authentication required'; end if;
  select w.workspace_id into wid
  from veto.pilot_workspace_members m
  join veto.pilot_workspaces w on w.workspace_id=m.workspace_id
  where m.user_id=uid and m.role='ADMIN' and w.status='ACTIVE'
  order by w.created_at desc limit 1;
  if wid is null then raise exception 'active pilot admin workspace required'; end if;

  update veto.pilot_workspaces
     set commercial_terms_locked_at=coalesce(commercial_terms_locked_at,now()),
         commercial_terms_locked_by=coalesce(commercial_terms_locked_by,uid)
   where workspace_id=wid;

  return jsonb_build_object('workspace_id',wid,'locked',true);
end $$;

revoke all on function public.veto_lock_current_pilot_commercial_terms() from public,anon;
grant execute on function public.veto_lock_current_pilot_commercial_terms() to authenticated;

comment on function public.veto_lock_current_pilot_commercial_terms() is
  'Locks pre-agreed pilot success criteria/scope before commercial outcome review to prevent hindsight editing.';
