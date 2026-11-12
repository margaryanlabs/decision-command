-- VETO Charts Community Trust & Safety V1
-- Charts consumer Supabase ONLY. Additive migration, NEVER the institutional DB.
begin;

create table if not exists public.vc_community_comment_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.vc_community_profiles(user_id) on delete cascade,
  comment_id uuid not null references public.vc_community_comments(id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 15 and 1000),
  status text not null default 'open' check (status in ('open','reviewed','dismissed')),
  created_at timestamptz not null default clock_timestamp(),
  unique(reporter_id,comment_id)
);
create index if not exists vc_community_comment_reports_open_idx
 on public.vc_community_comment_reports(created_at desc) where status='open';

alter table public.vc_community_comment_reports enable row level security;
revoke all on public.vc_community_comment_reports from anon,authenticated;
grant select on public.vc_community_comment_reports to authenticated;
grant insert(reporter_id,comment_id,reason) on public.vc_community_comment_reports to authenticated;

create policy vc_community_comment_reports_owner_read
 on public.vc_community_comment_reports for select to authenticated
 using (reporter_id=(select auth.uid()));
create policy vc_community_comment_reports_owner_create
 on public.vc_community_comment_reports for insert to authenticated
 with check (
   reporter_id=(select auth.uid()) and status='open' and
   exists(select 1 from public.vc_community_comments c
      join public.vc_community_ideas i on i.id=c.idea_id
      where c.id=comment_id and c.status='published' and i.status='published')
 );

-- Isolated private grants: no browser role may inspect or change moderator roster.
create table if not exists vc_community_internal.moderators (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp()
);
create table if not exists vc_community_internal.moderation_actions (
  id bigint generated always as identity primary key,
  moderator_id uuid not null references auth.users(id),
  action text not null check (action in ('hide','restore','dismiss','review')),
  target_type text not null check (target_type in ('idea','comment','idea_report','comment_report')),
  target_id uuid not null,
  reason text not null check (char_length(btrim(reason)) between 8 and 1000),
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists vc_community_moderation_actions_recent_idx
 on vc_community_internal.moderation_actions(created_at desc);
alter table vc_community_internal.moderators enable row level security;
alter table vc_community_internal.moderation_actions enable row level security;
revoke all on vc_community_internal.moderators from public, anon, authenticated;
revoke all on vc_community_internal.moderation_actions from public, anon, authenticated;
revoke all on schema vc_community_internal from public,anon,authenticated;

-- Privileged read path with an explicit caller authentication + current roster check.
-- The private roster is never readable by anon/authenticated or based on user_metadata.
create or replace function public.vc_community_moderation_queue(
  p_status text default 'open',p_limit integer default 50
)
returns table (
  report_id uuid,target_type text,target_id uuid,reporter_id uuid,
  reason text,status text,created_at timestamptz,
  reported_text text,idea_id uuid
)
language plpgsql security definer set search_path=pg_catalog
as $$
declare v_caller uuid:=auth.uid();
begin
  if v_caller is null or not exists(
     select 1 from vc_community_internal.moderators m where m.user_id=v_caller
  ) then
    raise exception 'COMMUNITY_MODERATION_FORBIDDEN' using errcode='42501';
  end if;
  if p_status not in ('open','reviewed','dismissed','all') then
    raise exception 'COMMUNITY_INVALID_REPORT_STATUS' using errcode='22023';
  end if;
  return query
  select all_reports.id,all_reports.type,all_reports.target,
         all_reports.reporter,all_reports.report_reason,all_reports.state,
         all_reports.created,all_reports.content,all_reports.related_idea
  from (
     select r.id,'idea_report'::text as type,r.idea_id as target,
       r.reporter_id as reporter,r.reason as report_reason,
       r.status as state,r.created_at as created,
       left(i.title || ': ' || i.thesis,240)::text as content,
       r.idea_id as related_idea
       from public.vc_community_reports r
       left join public.vc_community_ideas i on i.id=r.idea_id
     union all
     select r.id,'comment_report'::text as type,r.comment_id as target,
       r.reporter_id as reporter,r.reason as report_reason,
       r.status as state,r.created_at as created,
       left(c.body,240)::text as content,
       c.idea_id as related_idea
       from public.vc_community_comment_reports r
       left join public.vc_community_comments c on c.id=r.comment_id
  ) all_reports
  where p_status='all' or all_reports.state=p_status
  order by all_reports.created desc
  limit least(greatest(coalesce(p_limit,50),1),100);
end;
$$;

-- Atomic state change, append-only audit. No bypass to alter author, text,
-- timestamps or immutable idea originals.
create or replace function public.vc_community_moderate(
  p_action text,p_target_type text,p_target_id uuid,p_reason text
)
returns boolean language plpgsql security definer set search_path=pg_catalog
as $$
declare
  v_caller uuid:=auth.uid();
  v_rows integer:=0;
  v_reason text:=btrim(coalesce(p_reason,''));
begin
  if v_caller is null or not exists(
      select 1 from vc_community_internal.moderators m where m.user_id=v_caller
  ) then
    raise exception 'COMMUNITY_MODERATION_FORBIDDEN' using errcode='42501';
  end if;
  if char_length(v_reason)<8 or char_length(v_reason)>1000 then
    raise exception 'COMMUNITY_MODERATION_REASON_REQUIRED' using errcode='22023';
  end if;
  if p_action in ('hide','restore') and p_target_type='idea' then
    update public.vc_community_ideas
      set status=case when p_action='hide' then 'hidden' else 'published' end
      where id=p_target_id and status in ('published','hidden');
    get diagnostics v_rows=row_count;
  elsif p_action in ('hide','restore') and p_target_type='comment' then
    update public.vc_community_comments
      set status=case when p_action='hide' then 'hidden' else 'published' end
      where id=p_target_id and status in ('published','hidden');
    get diagnostics v_rows=row_count;
  elsif p_action in ('dismiss','review') and p_target_type='idea_report' then
    update public.vc_community_reports
      set status=case when p_action='dismiss' then 'dismissed' else 'reviewed' end
      where id=p_target_id and status='open';
    get diagnostics v_rows=row_count;
  elsif p_action in ('dismiss','review') and p_target_type='comment_report' then
    update public.vc_community_comment_reports
      set status=case when p_action='dismiss' then 'dismissed' else 'reviewed' end
      where id=p_target_id and status='open';
    get diagnostics v_rows=row_count;
  else
    raise exception 'COMMUNITY_INVALID_MODERATION_ACTION' using errcode='22023';
  end if;
  if v_rows=0 then
    raise exception 'COMMUNITY_MODERATION_TARGET_NOT_FOUND_OR_UNCHANGED' using errcode='P0002';
  end if;
  insert into vc_community_internal.moderation_actions
    (moderator_id,action,target_type,target_id,reason)
  values(v_caller,p_action,p_target_type,p_target_id,v_reason);
  return true;
end;
$$;

-- Postgres grants EXECUTE to PUBLIC by default for new functions.
-- Explicitly remove it here and allow only signed-in JWTs, whose
-- authorization is rechecked against the private moderator roster on EVERY call.
revoke all on function public.vc_community_moderation_queue(text,integer) from public,anon,authenticated;
revoke all on function public.vc_community_moderate(text,text,uuid,text) from public,anon,authenticated;
grant execute on function public.vc_community_moderation_queue(text,integer) to authenticated;
grant execute on function public.vc_community_moderate(text,text,uuid,text) to authenticated;

commit;
