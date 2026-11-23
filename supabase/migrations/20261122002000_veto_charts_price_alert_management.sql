-- VETO Charts only. Rule state and delivery provenance.
alter table public.vc_chart_price_alerts
  add column paused_at timestamptz,
  add column resumed_at timestamptz,
  add column telegram_handoff text check (telegram_handoff in ('QUEUED','NOT_QUEUED'));

create function public.vc_chart_alert_pause(p_id uuid, p_paused boolean)
returns boolean language sql security definer set search_path='' as $$
  with changed as (
    update public.vc_chart_price_alerts a
    set paused_at=case when p_paused then statement_timestamp() end,
        resumed_at=case when p_paused then a.resumed_at else statement_timestamp() end,
        next_check_at=case when p_paused then a.next_check_at else statement_timestamp() end
    where a.id=p_id and a.user_id=(select auth.uid()) and a.fired_close_ms is null
      and p_paused=(a.paused_at is null)
    returning 1
  )
  select exists (select from changed)
$$;
revoke all on function public.vc_chart_alert_pause(uuid,boolean) from public,anon,authenticated;
grant execute on function public.vc_chart_alert_pause(uuid,boolean) to authenticated;

create or replace function public.vc_chart_alert_claim() returns table (
  id uuid, market text, timeframe text, direction text, level numeric, created_at timestamptz
) language sql security definer set search_path='' as $$
  with due as (
    select a.id from public.vc_chart_price_alerts a
    where a.fired_close_ms is null and a.paused_at is null and a.next_check_at<=statement_timestamp()
    order by a.next_check_at,a.id limit 30 for update skip locked
  )
  update public.vc_chart_price_alerts a set next_check_at=statement_timestamp() + interval '120 seconds'
  from due where a.id=due.id
  returning a.id,a.market,a.timeframe,a.direction,a.level,coalesce(a.resumed_at,a.created_at)
$$;
revoke all on function public.vc_chart_alert_claim() from public,anon,authenticated;
grant execute on function public.vc_chart_alert_claim() to service_role;

create or replace function public.vc_chart_alert_fire(p_id uuid,p_close_ms bigint,p_previous numeric,p_price numeric)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  fired public.vc_chart_price_alerts%rowtype;
  target bigint;
begin
  update public.vc_chart_price_alerts a set fired_close_ms=p_close_ms,fired_previous=p_previous,fired_price=p_price,
    telegram_handoff=case when a.telegram then 'NOT_QUEUED' end
  where a.id=p_id and a.fired_close_ms is null and a.paused_at is null
    and p_close_ms between 1 and 253402300799998
    and (p_close_ms+1) % (case a.timeframe when '5m' then 300000 when '15m' then 900000
      when '1h' then 3600000 when '4h' then 14400000 when '1d' then 86400000 end) = 0
    and p_close_ms+1 > extract(epoch from coalesce(a.resumed_at,a.created_at))*1000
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
      update public.vc_chart_price_alerts set telegram_handoff='QUEUED' where id=fired.id;
    end if;
  end if;
  return true;
end $$;
revoke all on function public.vc_chart_alert_fire(uuid,bigint,numeric,numeric) from public,anon,authenticated;
grant execute on function public.vc_chart_alert_fire(uuid,bigint,numeric,numeric) to service_role;

-- Delivery state only. Telegram recipients and worker payloads stay private.
create function public.vc_chart_alert_delivery()
returns table (id uuid, status text) language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then return; end if;
  if to_regclass('public.vc_telegram_jobs') is null then
    return query
      select a.id, case when a.telegram_handoff='NOT_QUEUED' then 'NOT_QUEUED' else 'UNKNOWN' end
      from public.vc_chart_price_alerts a
      where a.user_id=(select auth.uid()) and a.telegram and a.fired_close_ms is not null;
    return;
  end if;
  return query
    select a.id, case
      when a.telegram_handoff='NOT_QUEUED' then 'NOT_QUEUED'
      when j.state='completed' and j.result_code='DELIVERED' then 'DELIVERED'
      when j.state in ('queued','working') then 'PENDING'
      when j.state='uncertain' then 'UNCERTAIN'
      when j.state='failed' then 'FAILED'
      when j.state='completed' then 'SKIPPED'
      else 'UNKNOWN'
    end
    from public.vc_chart_price_alerts a
    left join public.vc_telegram_jobs j on j.dedup_key='chart-alert:' || a.id
    where a.user_id=(select auth.uid()) and a.telegram and a.fired_close_ms is not null;
end
$$;
revoke all on function public.vc_chart_alert_delivery() from public,anon,authenticated;
grant execute on function public.vc_chart_alert_delivery() to authenticated;
