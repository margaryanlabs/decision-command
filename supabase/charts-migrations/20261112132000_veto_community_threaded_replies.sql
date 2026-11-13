-- VETO Charts Community / Threaded Replies V1
-- Additive, consumer Charts project only. Do NOT put in institutional migrations.
begin;
alter table public.vc_community_comments
  add column if not exists parent_id uuid;
create index if not exists vc_community_comments_parent_idx
  on public.vc_community_comments(parent_id,created_at)
  where parent_id is not null;

-- A deleted root comment turns its replies into top-level comments.
-- The original text of unrelated market ideas stays untouched.
do $$
begin
  if not exists(
    select 1 from pg_constraint
    where conname='vc_community_comments_parent_fk'
      and conrelid='public.vc_community_comments'::regclass
  ) then
    alter table public.vc_community_comments
      add constraint vc_community_comments_parent_fk
      foreign key(parent_id) references public.vc_community_comments(id)
      on delete set null;
  end if;
end $$;

-- DB-enforced parent invariants; no client-controlled thread spoofing.
-- Preserve one reply level so long discussions remain readable and bounded.
create or replace function vc_community_internal.validate_comment_reply()
returns trigger language plpgsql security definer set search_path=pg_catalog
as $$
declare
  v_idea_id uuid;
  v_status text;
  v_ancestor uuid;
begin
  if new.parent_id is null then return new; end if;
  if new.parent_id = new.id then
    raise exception 'COMMUNITY_REPLY_SELF_REFERENCE' using errcode='23514';
  end if;
  select parent.idea_id,parent.status,parent.parent_id
    into v_idea_id,v_status,v_ancestor
    from public.vc_community_comments parent
    where parent.id=new.parent_id;
  if not found or v_idea_id<>new.idea_id or v_status<>'published'
     or v_ancestor is not null then
    raise exception 'COMMUNITY_REPLY_PARENT_INVALID' using errcode='23514';
  end if;
  return new;
end $$;
revoke all on function vc_community_internal.validate_comment_reply() from public,anon,authenticated;
drop trigger if exists vc_community_comment_reply_guard on public.vc_community_comments;
create trigger vc_community_comment_reply_guard
 before insert on public.vc_community_comments
 for each row execute function vc_community_internal.validate_comment_reply();

-- Existing RLS INSERT policy still binds author_id=auth.uid() and only
-- permits published ideas. Grant exactly one additional insertion column.
grant insert(parent_id) on public.vc_community_comments to authenticated;

commit;
