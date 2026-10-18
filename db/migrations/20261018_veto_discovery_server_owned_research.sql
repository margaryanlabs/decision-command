
-- VETO / autonomous discovery v1: DB-owned, publicly inspectable, no trading authority.
-- Source: Hyperliquid public metaAndAssetCtxs, received by pg_net in Postgres.
-- The receipt timestamp is NOT exchange-attested; outcomes are research-only.

create table if not exists public.veto_discovery_sr_requests (
 request_id bigint primary key,
 queued_at timestamptz not null default clock_timestamp(),
 processed_at timestamptz,
 status text not null default 'PENDING',
 reason text,
 constraint sr_req_state check (status in ('PENDING','INGESTED','HTTP_ERROR','BAD_PAYLOAD','NO_RESPONSE','PROCESSING_ERROR'))
);
create table if not exists public.veto_discovery_sr_ticks (
 request_id bigint not null references public.veto_discovery_sr_requests(request_id),
 symbol text not null,
 observed_at timestamptz not null,
 price numeric(30,12) not null check(price > 0),
 change24h_pct numeric(18,9) not null,
 volume24h_usd numeric(30,4) not null check(volume24h_usd >= 0),
 oi_usd numeric(30,4) not null check(oi_usd >= 0),
 funding numeric(20,12) not null,
 source text not null default 'HYPERLIQUID_PGNET',
 primary key(request_id,symbol)
);
create index if not exists veto_discovery_sr_ticks_symbol_time on public.veto_discovery_sr_ticks(symbol,observed_at desc);
create table if not exists public.veto_discovery_sr_hypotheses (
 id uuid primary key default gen_random_uuid(),
 baseline_request_id bigint not null references public.veto_discovery_sr_requests(request_id),
 protocol text not null default 'veto-discovery-server-forward-v1',
 symbol text not null,
 pattern text not null check(pattern in ('PRICE_DISLOCATION','FUNDING_PRESSURE','HIGH_TURNOVER')),
 direction text not null check(direction in ('UP','DOWN','ABSOLUTE')),
 registered_at timestamptz not null default clock_timestamp(),
 quote_received_at timestamptz not null,
 entry_price numeric(30,12) not null check(entry_price>0),
 reference_value double precision not null,
 peer_median double precision not null,
 robust_deviation double precision not null,
 threshold_pct numeric(8,4) not null,
 target_at timestamptz not null,
 source text not null default 'HYPERLIQUID_PGNET',
 research_only boolean not null default true check(research_only=true),
 unique(baseline_request_id,symbol,pattern)
);
create index if not exists veto_discovery_sr_hypotheses_due on public.veto_discovery_sr_hypotheses(target_at);
create index if not exists veto_discovery_sr_hypotheses_recent on public.veto_discovery_sr_hypotheses(symbol,pattern,registered_at desc);
create table if not exists public.veto_discovery_sr_outcomes (
 id uuid primary key default gen_random_uuid(),
 hypothesis_id uuid not null unique references public.veto_discovery_sr_hypotheses(id),
 status text not null check(status in ('SUPPORTED','NOT_SUPPORTED','MISSING_FUTURE_QUOTE')),
 assessed_at timestamptz not null default clock_timestamp(),
 future_request_id bigint references public.veto_discovery_sr_requests(request_id),
 quote_received_at timestamptz,
 future_price numeric(30,12),
 observed_return_pct double precision,
 hypothesis_move_pct double precision,
 constraint sr_outcome_complete check(
   (status='MISSING_FUTURE_QUOTE' and future_request_id is null and quote_received_at is null and future_price is null and observed_return_pct is null and hypothesis_move_pct is null)
   or (status in ('SUPPORTED','NOT_SUPPORTED') and future_request_id is not null and quote_received_at is not null and future_price > 0 and observed_return_pct is not null and hypothesis_move_pct is not null)
 )
);

alter table public.veto_discovery_sr_requests enable row level security;
alter table public.veto_discovery_sr_ticks enable row level security;
alter table public.veto_discovery_sr_hypotheses enable row level security;
alter table public.veto_discovery_sr_outcomes enable row level security;
revoke all on table public.veto_discovery_sr_requests from public,anon,authenticated;
revoke all on table public.veto_discovery_sr_ticks from public,anon,authenticated;
revoke all on table public.veto_discovery_sr_hypotheses from public,anon,authenticated;
revoke all on table public.veto_discovery_sr_outcomes from public,anon,authenticated;
grant select on table public.veto_discovery_sr_ticks,public.veto_discovery_sr_hypotheses,public.veto_discovery_sr_outcomes to anon,authenticated;
create policy "read market receipts only" on public.veto_discovery_sr_ticks for select to anon,authenticated using(true);
create policy "read public research protocols only" on public.veto_discovery_sr_hypotheses for select to anon,authenticated using(true);
create policy "read published outcomes only" on public.veto_discovery_sr_outcomes for select to anon,authenticated using(true);

create or replace function public.veto_discovery_sr_immutable() returns trigger
language plpgsql set search_path='' as $$
begin
 raise exception 'VETO_DISCOVERY_IMMUTABLE_RESEARCH_EVIDENCE';
end $$;
create trigger veto_discovery_sr_tick_immutable before update or delete on public.veto_discovery_sr_ticks for each row execute function public.veto_discovery_sr_immutable();
create trigger veto_discovery_sr_hypothesis_immutable before update or delete on public.veto_discovery_sr_hypotheses for each row execute function public.veto_discovery_sr_immutable();
create trigger veto_discovery_sr_outcome_immutable before update or delete on public.veto_discovery_sr_outcomes for each row execute function public.veto_discovery_sr_immutable();

-- Process exactly one already received public HTTP response. No writes to orders, wallets, admission.
create or replace function public.veto_discovery_sr_ingest(p_request_id bigint)
returns void language plpgsql security definer set search_path='' as $$
declare
 v_queued timestamptz;
 v_response record;
 v_payload jsonb;
 v_written integer;
begin
 select queued_at into v_queued from public.veto_discovery_sr_requests where request_id=p_request_id for update;
 if v_queued is null then return; end if;
 select id,status_code,content,timed_out,error_msg,created into v_response
 from net._http_response where id=p_request_id order by created desc limit 1;
 if not found then return; end if;
 if v_response.status_code is distinct from 200 or coalesce(v_response.timed_out,false) or v_response.error_msg is not null then
   update public.veto_discovery_sr_requests set processed_at=clock_timestamp(),status='HTTP_ERROR',reason=left(coalesce(v_response.error_msg,v_response.status_code::text,'UNKNOWN'),100) where request_id=p_request_id;
   return;
 end if;
 if v_response.created < v_queued or v_response.created > clock_timestamp() + interval '5 seconds'
    or v_response.created < clock_timestamp() - interval '3 minutes' then
   update public.veto_discovery_sr_requests set processed_at=clock_timestamp(),status='BAD_PAYLOAD',reason='BAD_RESPONSE_RECEIPT_TIME' where request_id=p_request_id;
   return;
 end if;
 begin
   v_payload := v_response.content::jsonb;
 exception when others then
   update public.veto_discovery_sr_requests set processed_at=clock_timestamp(),status='BAD_PAYLOAD',reason='INVALID_JSON' where request_id=p_request_id;
   return;
 end;
 if jsonb_typeof(v_payload) <> 'array' or jsonb_array_length(v_payload) <> 2
   or jsonb_typeof(v_payload->0->'universe') <> 'array' or jsonb_typeof(v_payload->1) <> 'array'
   or jsonb_array_length(v_payload->0->'universe') <> jsonb_array_length(v_payload->1)
   or jsonb_array_length(v_payload->1) < 30 then
   update public.veto_discovery_sr_requests set processed_at=clock_timestamp(),status='BAD_PAYLOAD',reason='UNEXPECTED_HYPERLIQUID_SHAPE' where request_id=p_request_id;
   return;
 end if;

 with raw as (
   select u.value->>'name' as symbol,
     v_payload->1->((u.idx-1)::integer) as j,
     coalesce((u.value->>'isDelisted')='true',false) as delisted
   from jsonb_array_elements(v_payload->0->'universe') with ordinality as u(value,idx)
 ), source_fields as (
   select symbol,delisted,
     coalesce(nullif(j->>'midPx',''),j->>'markPx') as price_text,
     j->>'prevDayPx' as previous_text,j->>'dayNtlVlm' as volume_text,
     j->>'openInterest' as oi_text,j->>'funding' as funding_text
   from raw
   where symbol = any(array[
     'BTC','ETH','SOL','BNB','XRP','DOGE','AVAX','LINK','SUI','AAVE',
     'HYPE','ADA','TRX','LTC','BCH','UNI','NEAR','ARB','OP','APT',
     'INJ','SEI','PEPE','WIF','ONDO','ENA','PENDLE','TAO','FARTCOIN','WLD'
   ])
 ), parsed as (
   select symbol,delisted,
    case when price_text ~ '^[+]?[0-9]+([.][0-9]+)?$' then price_text::numeric end as price,
    case when previous_text ~ '^[+]?[0-9]+([.][0-9]+)?$' then previous_text::numeric end as previous,
    case when volume_text ~ '^[+]?[0-9]+([.][0-9]+)?$' then volume_text::numeric end as volume,
    case when oi_text ~ '^[+]?[0-9]+([.][0-9]+)?$' then oi_text::numeric end as oi,
    case when funding_text ~ '^[+-]?[0-9]+([.][0-9]+)?$' then funding_text::numeric end as funding
   from source_fields
 )
 insert into public.veto_discovery_sr_ticks(request_id,symbol,observed_at,price,change24h_pct,volume24h_usd,oi_usd,funding)
 select p_request_id,symbol,v_response.created,round(price,12),
    round((price/previous-1)*100,9),round(volume,4),round(oi*price,4),round(funding,12)
 from parsed
 where not delisted and price>0 and previous>0 and price<=1000000000 and previous<=1000000000
   and volume>=0 and volume<100000000000000 and oi>=0 and oi<=100000000000000
   and funding between -.02 and .02 and abs((price/previous-1)*100)<=250
 on conflict do nothing;
 get diagnostics v_written = row_count;
 update public.veto_discovery_sr_requests
 set processed_at=clock_timestamp(),status='INGESTED',reason='VALID_SYMBOLS_'||v_written
 where request_id=p_request_id;

 -- Register deterministic cross-sectional candidates only from this SAME incoming response.
 -- Frozen hypotheses are written BEFORE the future quotes exist and never updated.
 if v_written >= 8 and v_response.created > clock_timestamp() - interval '95 seconds' then
   with cohort as (
     select t.*, (t.volume24h_usd/t.oi_usd)::double precision as turnover
     from public.veto_discovery_sr_ticks t where t.request_id=p_request_id
       and t.volume24h_usd>=5000000 and t.oi_usd>=2000000
   ), med as (
     select percentile_cont(.5) within group(order by change24h_pct::double precision) as ch,
            percentile_cont(.5) within group(order by abs(funding::double precision)) as fu,
            percentile_cont(.5) within group(order by turnover) as tu,
            count(*) as n from cohort
   ), mad as (
     select m.*,
       percentile_cont(.5) within group(order by abs(c.change24h_pct::double precision-m.ch)) as ch_mad,
       percentile_cont(.5) within group(order by abs(abs(c.funding::double precision)-m.fu)) as fu_mad,
       percentile_cont(.5) within group(order by abs(c.turnover-m.tu)) as tu_mad
     from cohort c cross join med m group by m.ch,m.fu,m.tu,m.n
   ), candidates as (
     select c.*,v.pattern,v.direction,v.deviation,v.peer,v.threshold,v.minutes
     from cohort c cross join mad m
     cross join lateral (values
       ('PRICE_DISLOCATION'::text,
         case when c.change24h_pct::double precision > m.ch then 'DOWN' else 'UP' end,
         (c.change24h_pct::double precision-m.ch)/greatest(.75,m.ch_mad*1.4826),
         m.ch,.25::numeric,15),
       ('FUNDING_PRESSURE'::text,
         case when c.funding>0 then 'DOWN' else 'UP' end,
         (abs(c.funding::double precision)-m.fu)/greatest(.00005,m.fu_mad*1.4826),
         m.fu,.25::numeric,60),
       ('HIGH_TURNOVER'::text,'ABSOLUTE'::text,
         (c.turnover-m.tu)/greatest(.5,m.tu_mad*1.4826),
         m.tu,.75::numeric,15)
     ) v(pattern,direction,deviation,peer,threshold,minutes)
     where m.n>=8 and (
       (v.pattern='PRICE_DISLOCATION' and abs(c.change24h_pct::double precision-m.ch)>=4 and abs(v.deviation)>=2.75)
       or (v.pattern='FUNDING_PRESSURE' and abs(c.funding)>=.00025 and v.deviation>=2.75)
       or (v.pattern='HIGH_TURNOVER' and c.turnover>=3 and v.deviation>=2.75)
     )
   )
   insert into public.veto_discovery_sr_hypotheses
     (baseline_request_id,symbol,pattern,direction,registered_at,quote_received_at,entry_price,
      reference_value,peer_median,robust_deviation,threshold_pct,target_at)
   select p_request_id,c.symbol,c.pattern,c.direction,clock_timestamp(),c.observed_at,c.price,
      case c.pattern when 'PRICE_DISLOCATION' then c.change24h_pct::double precision
           when 'FUNDING_PRESSURE' then c.funding::double precision else c.turnover end,
      c.peer,c.deviation,c.threshold,clock_timestamp()+make_interval(mins=>c.minutes)
   from candidates c
   where not exists (
     select 1 from public.veto_discovery_sr_hypotheses h
     where h.symbol=c.symbol and h.pattern=c.pattern
       and h.registered_at > clock_timestamp()- interval '2 hours'
   )
   on conflict do nothing;
 end if;
end $$;

-- Append-only future check. Timestamp is pg_net database HTTP receipt time, not exchange signed.
create or replace function public.veto_discovery_sr_settle()
returns void language plpgsql security definer set search_path='' as $$
begin
 with due as (
    select h.*, t.request_id as next_request_id,t.price as next_price,
       t.observed_at as next_at
    from public.veto_discovery_sr_hypotheses h
    left join public.veto_discovery_sr_outcomes o on o.hypothesis_id=h.id
    left join lateral (
      select t.request_id,t.price,t.observed_at
      from public.veto_discovery_sr_ticks t
      where t.symbol=h.symbol and t.request_id>h.baseline_request_id
        and t.observed_at>=h.target_at
        and t.observed_at<=h.target_at+interval '2 minutes'
      order by t.observed_at asc,t.request_id asc limit 1
    ) t on true
    where o.hypothesis_id is null and h.target_at<=clock_timestamp()
      and h.registered_at <= clock_timestamp()-interval '1 minute'
    order by h.target_at asc limit 250
 ), move as (
    select d.*,
      case when d.next_price is not null
        then 100.0*(d.next_price::double precision / d.entry_price::double precision - 1)
      end as raw_change
    from due d
 ), results as (
    select m.*,
      case when m.direction='ABSOLUTE' then abs(m.raw_change)
        when m.direction='UP' then m.raw_change else -m.raw_change end as scored
    from move m
 )
 insert into public.veto_discovery_sr_outcomes(
    hypothesis_id,status,future_request_id,quote_received_at,future_price,observed_return_pct,hypothesis_move_pct
 )
 select r.id,
     case when r.next_request_id is null then 'MISSING_FUTURE_QUOTE'
       when r.scored>=r.threshold_pct::double precision then 'SUPPORTED' else 'NOT_SUPPORTED' end,
     r.next_request_id,r.next_at,r.next_price,r.raw_change,r.scored
 from results r where r.next_request_id is not null
   or clock_timestamp()>r.target_at+interval '2 minutes'
 on conflict(hypothesis_id) do nothing;
end $$;

-- Single constrained cron transaction. No API keys, no billing endpoints, no orders.
create or replace function public.veto_discovery_sr_tick()
returns void language plpgsql security definer set search_path='' as $$
declare v_request record;v_id bigint;v_has_response boolean;
begin
 if not pg_catalog.pg_try_advisory_xact_lock(4761292026) then return; end if;
 for v_request in
    select * from public.veto_discovery_sr_requests
    where processed_at is null
      and queued_at < clock_timestamp()-interval '8 seconds'
    order by queued_at asc limit 4 for update skip locked
 loop
   select exists(select 1 from net._http_response r where r.id=v_request.request_id) into v_has_response;
   if v_has_response then
     begin
       perform public.veto_discovery_sr_ingest(v_request.request_id);
     exception when others then
       update public.veto_discovery_sr_requests
         set processed_at=clock_timestamp(),status='PROCESSING_ERROR',
             reason=left(sqlstate||':'||sqlerrm,120)
       where request_id=v_request.request_id;
     end;
   elsif v_request.queued_at < clock_timestamp()-interval '3 minutes' then
     update public.veto_discovery_sr_requests set processed_at=clock_timestamp(),status='NO_RESPONSE',reason='PG_NET_NO_RESPONSE_IN_3M'
     where request_id=v_request.request_id;
   end if;
 end loop;
 perform public.veto_discovery_sr_settle();
 if (select count(*) from public.veto_discovery_sr_requests where processed_at is null) < 2 then
    v_id:=net.http_post(url:='https://api.hyperliquid.xyz/info',
       body:='{"type":"metaAndAssetCtxs"}'::jsonb,timeout_milliseconds:=9000);
    insert into public.veto_discovery_sr_requests(request_id) values(v_id) on conflict do nothing;
 end if;
end $$;

revoke all on function public.veto_discovery_sr_immutable() from public,anon,authenticated;
revoke all on function public.veto_discovery_sr_ingest(bigint) from public,anon,authenticated;
revoke all on function public.veto_discovery_sr_settle() from public,anon,authenticated;
revoke all on function public.veto_discovery_sr_tick() from public,anon,authenticated;
-- Cron runs as the DB owner (postgres). No anonymous write surface.
select cron.schedule('veto-discovery-server-research-minute','* * * * *',
  'select public.veto_discovery_sr_tick()');
