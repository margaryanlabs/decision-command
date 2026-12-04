-- Charts Supabase only. Keep observations when users delete their alert rules.
create table public.vc_chart_notification_inbox (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  market text not null,
  timeframe text not null,
  direction text not null,
  level numeric(25,12) not null,
  price numeric(25,12) not null,
  close_ms bigint not null,
  telegram boolean not null,
  telegram_handoff text,
  read_at timestamptz
);
create index vc_chart_notification_owner_order
  on public.vc_chart_notification_inbox(owner_id,close_ms desc,id desc);
create index vc_chart_notification_owner_unread
  on public.vc_chart_notification_inbox(owner_id,close_ms desc,id desc) where read_at is null;
alter table public.vc_chart_notification_inbox enable row level security;
revoke all on public.vc_chart_notification_inbox from public,anon,authenticated;

create function public.vc_chart_notification_record()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.vc_chart_notification_inbox
    (id,owner_id,market,timeframe,direction,level,price,close_ms,telegram,telegram_handoff)
  values
    (new.id,new.user_id,new.market,new.timeframe,new.direction,new.level,new.fired_price,
     new.fired_close_ms,new.telegram,new.telegram_handoff)
  on conflict(id) do update set telegram_handoff=excluded.telegram_handoff
    where public.vc_chart_notification_inbox.owner_id=excluded.owner_id;
  return new;
end;
$$;
revoke all on function public.vc_chart_notification_record() from public,anon,authenticated;
create trigger vc_chart_notification_record
after update of fired_close_ms,telegram_handoff on public.vc_chart_price_alerts
for each row when (new.fired_close_ms is not null)
execute function public.vc_chart_notification_record();

insert into public.vc_chart_notification_inbox
  (id,owner_id,market,timeframe,direction,level,price,close_ms,telegram,telegram_handoff)
select id,user_id,market,timeframe,direction,level,fired_price,fired_close_ms,telegram,telegram_handoff
from public.vc_chart_price_alerts where fired_close_ms is not null
on conflict(id) do nothing;

create function public.vc_chart_notifications(
  p_unread boolean default false, p_before_close bigint default null, p_before_id uuid default null
) returns table (
  id uuid, market text, timeframe text, direction text, level numeric, price numeric, close_ms bigint,
  read_at timestamptz, telegram_status text
) language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or (p_before_close is null) <> (p_before_id is null) then return; end if;
  return query
    with page as materialized (
      select n.* from public.vc_chart_notification_inbox n
      where n.owner_id=(select auth.uid()) and (p_unread is not true or n.read_at is null)
        and (p_before_close is null or (n.close_ms,n.id)<(p_before_close,p_before_id))
      order by n.close_ms desc,n.id desc limit 26
    )
    select n.id,n.market,n.timeframe,n.direction,n.level,n.price,n.close_ms,n.read_at,
      case
        when not n.telegram then null
        when n.telegram_handoff='NOT_QUEUED' then 'NOT_QUEUED'
        when j.state='completed' and j.result_code='DELIVERED' then 'DELIVERED'
        when j.state in ('queued','working') then 'PENDING'
        when j.state='uncertain' then 'UNCERTAIN'
        when j.state='failed' then 'FAILED'
        when j.state='completed' then 'SKIPPED'
        else 'UNKNOWN'
      end
    from page n left join public.vc_telegram_jobs j on j.dedup_key='chart-alert:' || n.id
    order by n.close_ms desc,n.id desc;
exception when undefined_table then
  -- Legacy Charts schemas can accept in-app receipts before Telegram is configured.
  return query
    select n.id,n.market,n.timeframe,n.direction,n.level,n.price,n.close_ms,n.read_at,
      case when n.telegram then coalesce(nullif(n.telegram_handoff,'QUEUED'),'UNKNOWN') end
    from public.vc_chart_notification_inbox n
    where n.owner_id=(select auth.uid()) and (p_unread is not true or n.read_at is null)
      and (p_before_close is null or (n.close_ms,n.id)<(p_before_close,p_before_id))
    order by n.close_ms desc,n.id desc limit 26;
end;
$$;
revoke all on function public.vc_chart_notifications(boolean,bigint,uuid) from public,anon,authenticated;
grant execute on function public.vc_chart_notifications(boolean,bigint,uuid) to authenticated;

create function public.vc_chart_notification_read(p_id uuid,p_read boolean)
returns boolean language sql security definer set search_path='' as $$
  with updated as (
    update public.vc_chart_notification_inbox n
      set read_at=case when p_read then coalesce(n.read_at,statement_timestamp()) end
    where n.id=p_id and n.owner_id=(select auth.uid()) and p_read is not null
    returning 1
  )
  select exists(select from updated)
$$;
revoke all on function public.vc_chart_notification_read(uuid,boolean) from public,anon,authenticated;
grant execute on function public.vc_chart_notification_read(uuid,boolean) to authenticated;
