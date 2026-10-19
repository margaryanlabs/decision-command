-- VETO GENESIS v4. Additive and isolated from trading/payments.
alter table public.veto_genesis_idea_submissions
  add column if not exists public_opt_in boolean not null default false,
  add column if not exists published_at timestamptz;
grant select (public_opt_in, published_at) on public.veto_genesis_idea_submissions to authenticated;

create table if not exists public.veto_genesis_review_events (
  id bigint generated always as identity primary key,
  idea_id uuid not null references public.veto_genesis_idea_submissions(id) on delete cascade,
  actor_user_id uuid not null references auth.users(id),
  event_type text not null check (event_type in ('review','consent')),
  old_status text, new_status text, was_public boolean not null,
  is_public boolean not null, note text, created_at timestamptz not null default now()
);
alter table public.veto_genesis_review_events enable row level security;
revoke all on public.veto_genesis_review_events from public, anon, authenticated;

-- Opt-in can be explicitly changed by the author. Revocation instantly unpublishes.
create or replace function public.veto_genesis_set_public_consent(p_idea_id uuid, p_allow boolean)
returns boolean language plpgsql security definer set search_path=''
as $$
declare v_uid uuid := auth.uid(); v_before public.veto_genesis_idea_submissions%rowtype;
begin
  if v_uid is null or p_allow is null or p_idea_id is null then raise exception 'invalid consent request'; end if;
  select * into v_before from public.veto_genesis_idea_submissions
    where id=p_idea_id and user_id=v_uid for update;
  if not found then raise exception 'idea unavailable'; end if;
  if v_before.public_opt_in is distinct from p_allow then
    update public.veto_genesis_idea_submissions set public_opt_in=p_allow,published_at=null where id=p_idea_id;
    insert into public.veto_genesis_review_events
      (idea_id,actor_user_id,event_type,old_status,new_status,was_public,is_public,note)
      values(p_idea_id,v_uid,'consent',v_before.status,v_before.status,
       v_before.published_at is not null,false,case when p_allow then 'author opted in' else 'author withdrew consent' end);
  end if;
  return p_allow;
end
$$;
revoke all on function public.veto_genesis_set_public_consent(uuid,boolean) from public,anon;
grant execute on function public.veto_genesis_set_public_consent(uuid,boolean) to authenticated;

-- PUBLIC reads a narrow projection; no user IDs or unapproved text.
create or replace function public.veto_genesis_public_gallery(p_limit integer default 24)
returns table(id uuid,kind text,problem text,suggestion text,author_alias text,status text,published_at timestamptz)
language sql stable security definer set search_path=''
as $$
  select s.id,s.kind,s.problem,s.suggestion,s.author_alias,s.status,s.published_at
  from public.veto_genesis_idea_submissions s
  where s.public_opt_in and s.published_at is not null
    and s.status in ('reviewing','investigating','planned','shipped')
  order by s.published_at desc,s.id
  limit least(greatest(coalesce(p_limit,24),1),48)
$$;
revoke all on function public.veto_genesis_public_gallery(integer) from public;
grant execute on function public.veto_genesis_public_gallery(integer) to anon,authenticated;

-- All operator actions use existing enterprise operator membership (deny by default).
create or replace function public.veto_genesis_operator_queue(p_limit integer default 60)
returns table(id uuid,kind text,problem text,suggestion text,author_alias text,
status text,created_at timestamptz,public_opt_in boolean,published_at timestamptz)
language plpgsql stable security definer set search_path=''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from veto.enterprise_operator_users u
    where u.user_id=auth.uid() and u.enabled=true and u.disabled_at is null
  ) then raise exception 'operator access required'; end if;
  return query select s.id,s.kind,s.problem,s.suggestion,s.author_alias,
    s.status,s.created_at,s.public_opt_in,s.published_at
    from public.veto_genesis_idea_submissions s
    order by s.created_at desc,s.id
    limit least(greatest(coalesce(p_limit,60),1),100);
end
$$;
revoke all on function public.veto_genesis_operator_queue(integer) from public,anon;
grant execute on function public.veto_genesis_operator_queue(integer) to authenticated;

create or replace function public.veto_genesis_operator_review(
  p_idea_id uuid,p_status text,p_publish boolean,p_note text)
returns boolean language plpgsql security definer set search_path=''
as $$
declare v_uid uuid := auth.uid(); v_before public.veto_genesis_idea_submissions%rowtype;
v_public_at timestamptz;
begin
  if v_uid is null or not exists (
    select 1 from veto.enterprise_operator_users u
    where u.user_id=v_uid and u.enabled=true and u.disabled_at is null
  ) then raise exception 'operator access required'; end if;
  if p_idea_id is null or p_publish is null or p_status is null or
    p_status not in ('received','reviewing','investigating','planned','shipped','declined')
  then raise exception 'invalid review status'; end if;
  if p_note is null or length(btrim(p_note))<8 or length(btrim(p_note))>500
  then raise exception 'review note must be 8-500 characters'; end if;
  select * into v_before from public.veto_genesis_idea_submissions where id=p_idea_id for update;
  if not found then raise exception 'idea unavailable'; end if;
  if p_publish and (not v_before.public_opt_in or p_status in ('received','declined'))
  then raise exception 'cannot publish without author consent and review'; end if;
  v_public_at := case when p_publish then coalesce(v_before.published_at,now()) else null end;
  update public.veto_genesis_idea_submissions
    set status=p_status,status_updated_at=now(),published_at=v_public_at where id=p_idea_id;
  insert into public.veto_genesis_review_events
    (idea_id,actor_user_id,event_type,old_status,new_status,was_public,is_public,note)
    values(p_idea_id,v_uid,'review',v_before.status,p_status,
    v_before.published_at is not null,v_public_at is not null,btrim(p_note));
  return true;
end
$$;
revoke all on function public.veto_genesis_operator_review(uuid,text,boolean,text) from public,anon;
grant execute on function public.veto_genesis_operator_review(uuid,text,boolean,text) to authenticated;
