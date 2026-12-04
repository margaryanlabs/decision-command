-- VETO Charts Supabase only. Store user rules and single-delivery crossing receipts.
create table public.vc_chart_price_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  market text not null check (
    (market ~ '^(PURR/USDC|@[0-9]{1,8}|[A-Za-z0-9][A-Za-z0-9_.:-]{0,49})$')
    and position('..' in market)=0 and position('::' in market)=0
    and (market not like 'BINANCE:%' or market ~ '^BINANCE:(SPOT|USDM):[A-Z0-9]{4,28}$')
  ),
  timeframe text not null check (timeframe in ('5m','15m','1h','4h','1d')),
  direction text not null check (direction in ('ABOVE','BELOW')),
  level numeric(25,12) not null check (level between 0.000000000001 and 1000000000000),
  telegram boolean not null default false,
  created_at timestamptz not null default statement_timestamp(),
  next_check_at timestamptz not null default statement_timestamp(),
  fired_close_ms bigint,
  fired_price numeric(25,12),
  fired_previous numeric(25,12),
  check ((fired_close_ms is null and fired_price is null and fired_previous is null) or
    (fired_close_ms is not null and fired_price is not null and fired_previous is not null))
);
create index vc_chart_price_alerts_owner on public.vc_chart_price_alerts(user_id,created_at desc);
create index vc_chart_price_alerts_due on public.vc_chart_price_alerts(next_check_at,id) where fired_close_ms is null;
create unique index vc_chart_price_alerts_live_rule on public.vc_chart_price_alerts(user_id,market,timeframe,direction,level)
  where fired_close_ms is null;
alter table public.vc_chart_price_alerts enable row level security;
revoke all on public.vc_chart_price_alerts from public,anon,authenticated;
grant select,delete on public.vc_chart_price_alerts to authenticated;
grant insert(market,timeframe,direction,level,telegram) on public.vc_chart_price_alerts to authenticated;
grant all on public.vc_chart_price_alerts to service_role;
create policy vc_chart_alert_read_own on public.vc_chart_price_alerts for select to authenticated using ((select auth.uid())=user_id);
create policy vc_chart_alert_add_own on public.vc_chart_price_alerts for insert to authenticated with check ((select auth.uid())=user_id);
create policy vc_chart_alert_remove_own on public.vc_chart_price_alerts for delete to authenticated using ((select auth.uid())=user_id);

create function public.vc_chart_alert_bound_owner() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text,1465101));
  if (select count(*) from public.vc_chart_price_alerts where user_id=new.user_id) >= 25 then
    raise exception 'CHART_ALERT_LIMIT';
  end if;
  return new;
end $$;
revoke all on function public.vc_chart_alert_bound_owner() from public,anon,authenticated;
create trigger vc_chart_alert_owner_limit before insert on public.vc_chart_price_alerts
for each row execute function public.vc_chart_alert_bound_owner();

create function public.vc_chart_alert_claim() returns table (
  id uuid, market text, timeframe text, direction text, level numeric, created_at timestamptz
) language sql security definer set search_path='' as $$
  with due as (
    select a.id from public.vc_chart_price_alerts a
    where a.fired_close_ms is null and a.next_check_at<=statement_timestamp()
    order by a.next_check_at,a.id limit 30 for update skip locked
  )
  update public.vc_chart_price_alerts a set next_check_at=statement_timestamp() + interval '120 seconds'
  from due where a.id=due.id
  returning a.id,a.market,a.timeframe,a.direction,a.level,a.created_at
$$;
revoke all on function public.vc_chart_alert_claim() from public,anon,authenticated;
grant execute on function public.vc_chart_alert_claim() to service_role;

create function public.vc_chart_alert_fire(p_id uuid,p_close_ms bigint,p_previous numeric,p_price numeric)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  fired public.vc_chart_price_alerts%rowtype;
  target bigint;
begin
  update public.vc_chart_price_alerts a set fired_close_ms=p_close_ms,fired_previous=p_previous,fired_price=p_price
  where a.id=p_id and a.fired_close_ms is null
    and p_close_ms+1 > extract(epoch from a.created_at)*1000
    and p_close_ms < extract(epoch from statement_timestamp())*1000
    and p_previous between 0.000000000001 and 1000000000000
    and p_price between 0.000000000001 and 1000000000000
    and ((a.direction='ABOVE' and p_previous<a.level and p_price>=a.level) or
         (a.direction='BELOW' and p_previous>a.level and p_price<=a.level))
  returning a.* into fired;
  if not found then return false; end if;
  if fired.telegram and to_regclass('public.vc_telegram_identities') is not null
    and to_regclass('public.vc_telegram_jobs') is not null then
    select i.telegram_id into target from public.vc_telegram_identities i
    where i.owner_id=fired.user_id and i.bot_available and i.preferences->>'enabled'='true'
    order by i.telegram_id limit 1;
    if target is not null then
      insert into public.vc_telegram_jobs(dedup_key,kind,payload,telegram_id)
      values ('chart-alert:' || fired.id,'notification',jsonb_build_object(
        'owner',fired.user_id,'event',jsonb_build_object(
          'category','price_alert','importance','important','instrument',fired.market,
          'source',case when fired.market like 'BINANCE:%' then 'Binance' else 'Hyperliquid' end,
          'strategy','Price alert','mode','Observation','status',fired.direction,
          'reason',fired.timeframe || ' close ' || trim_scale(fired.fired_price)::text ||
            ' crossed ' || trim_scale(fired.level)::text,
          'when',to_jsonb(to_timestamp((fired.fired_close_ms+1)/1000.0))
        )
      ),target)
      on conflict(dedup_key) do nothing;
    end if;
  end if;
  return true;
end $$;
revoke all on function public.vc_chart_alert_fire(uuid,bigint,numeric,numeric) from public,anon,authenticated;
grant execute on function public.vc_chart_alert_fire(uuid,bigint,numeric,numeric) to service_role;
