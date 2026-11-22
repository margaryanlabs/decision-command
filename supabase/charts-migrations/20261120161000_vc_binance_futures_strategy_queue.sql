begin;

alter table vc_live_internal.live_bot_runs
 add column signal_after timestamptz not null default clock_timestamp(),
 add column signal_lease uuid,
 add column signal_lease_until timestamptz;

create table vc_live_internal.binance_futures_strategy_decisions (
 id uuid primary key default gen_random_uuid(),
 run_id uuid not null references vc_live_internal.live_bot_runs(id),
 revision integer not null check(revision>0),
 strategy_version text not null check(strategy_version in ('VETO_CATALOG_USDM_V1','HELIX_RESEARCH_V1')),
 bar_closed_at timestamptz not null,
 recorded_at timestamptz not null default clock_timestamp(),
 reason text not null check(length(reason) between 1 and 300),
 job_id uuid references vc_live_internal.perpetual_jobs(id),
 unique(run_id,strategy_version,bar_closed_at)
);
alter table vc_live_internal.binance_futures_strategy_decisions enable row level security;
revoke all on vc_live_internal.binance_futures_strategy_decisions from public,anon,authenticated,service_role;

create function vc_live_internal.take_futures_strategy()
returns jsonb language plpgsql security definer set search_path='' as $$
declare b vc_live_internal.live_bot_runs%rowtype;
 version text;
 equity numeric;
begin
 select target.* into b from vc_live_internal.live_bot_runs target
  join public.vc_live_exchange_accounts a on a.id=target.account_id and a.owner_id=target.owner_id
  join vc_live_internal.bot_market_releases r on r.id=target.release_id and r.venue=a.venue
    and r.market=target.market and r.strategy=target.strategy
  join vc_live_internal.live_bot_risk_receipts f on f.run_id=target.id and f.revision=target.revision
  where target.market='futures' and target.state='RUNNING' and a.mode='live' and a.venue='binance'
    and a.status='LIVE_APPROVED' and target.account_version=a.updated_at
    and target.credential_fingerprint=a.credential_fingerprint
    and r.strategy_version=case target.strategy when 'HELIX' then 'HELIX_RESEARCH_V1' else 'VETO_CATALOG_USDM_V1' end
    and r.revoked_at is null and r.approved_at<=clock_timestamp() and r.expires_at>clock_timestamp()
    and f.position_qty=0 and f.equity>0
    and f.observed_at between clock_timestamp()-interval '2 minutes' and clock_timestamp()
    and f.trading_day=(clock_timestamp() at time zone 'UTC')::date
    and target.signal_after<=clock_timestamp()
    and (target.signal_lease_until is null or target.signal_lease_until<=clock_timestamp())
    and not exists(select 1 from vc_live_internal.binance_futures_positions p
      where p.account_id=a.id and p.completed_at is null)
    and not exists(select 1 from vc_live_internal.perpetual_jobs j where j.account_id=a.id
      and j.state in ('QUEUED','CLAIMED','DISPATCHING','UNKNOWN','ACKNOWLEDGED','OPEN','PARTIAL'))
    and exists(select 1 from vc_live_internal.live_bot_trade_receipts t where t.account_id=a.id
      and t.market='futures' and t.venue=a.venue and t.credential_fingerprint=a.credential_fingerprint
      and t.verified_at between clock_timestamp()-interval '24 hours' and clock_timestamp())
  order by target.signal_after,target.id for update of target skip locked limit 1;
 if not found then return null; end if;
 update vc_live_internal.live_bot_runs set signal_lease=gen_random_uuid(),
  signal_lease_until=clock_timestamp()+interval '30 seconds' where id=b.id returning * into b;
 select strategy_version into strict version from vc_live_internal.bot_market_releases where id=b.release_id;
 select f.equity into strict equity from vc_live_internal.live_bot_risk_receipts f where f.run_id=b.id;
 return jsonb_build_object('runId',b.id,'lease',b.signal_lease,'ownerId',b.owner_id,'accountId',b.account_id,
  'fingerprint',b.credential_fingerprint,'revision',b.revision,'base',b.base,'strategy',b.strategy,
  'version',version,'equity',trim_scale(equity)::text,'capital',trim_scale(b.capital)::text,
  'maxNotional',trim_scale(b.max_notional)::text,'maxRisk',trim_scale(b.max_risk)::text,
  'stopBps',b.stop_bps,'leverage',b.leverage);
end;
$$;

create function vc_live_internal.save_futures_strategy(
 p_run uuid,p_lease uuid,p_revision integer,p_decision jsonb
) returns text language plpgsql security definer set search_path='' as $$
declare b vc_live_internal.live_bot_runs%rowtype;
 a public.vc_live_exchange_accounts%rowtype;
 r vc_live_internal.bot_market_releases%rowtype;
 bar timestamptz;
 expires timestamptz;
 o jsonb;
 decision_id uuid;
 v_job_id uuid;
 checked_at timestamptz;
 reason text;
begin
 -- Match the dispatch/control account-then-run lock order.
 select a0.* into a from public.vc_live_exchange_accounts a0 join vc_live_internal.live_bot_runs b0
  on a0.id=b0.account_id and a0.owner_id=b0.owner_id where b0.id=p_run for update of a0;
 if not found then return 'STRATEGY_LEASE_LOST'; end if;
 select * into b from vc_live_internal.live_bot_runs where id=p_run and revision=p_revision
  and signal_lease=p_lease and signal_lease_until>clock_timestamp()
  and state='RUNNING' and market='futures' for update;
 if not found or a.status<>'LIVE_APPROVED' or a.mode<>'live' or a.venue<>'binance'
    or b.account_version is distinct from a.updated_at
    or b.credential_fingerprint is distinct from a.credential_fingerprint then return 'STRATEGY_LEASE_LOST'; end if;
 select * into r from vc_live_internal.bot_market_releases where id=b.release_id and strategy=b.strategy
  and venue=a.venue and market=b.market and revoked_at is null
  and strategy_version=case b.strategy when 'HELIX' then 'HELIX_RESEARCH_V1' else 'VETO_CATALOG_USDM_V1' end for share;
 checked_at:=clock_timestamp();
 if not found or r.approved_at>checked_at or r.expires_at<=checked_at then return 'STRATEGY_RELEASE_UNAVAILABLE'; end if;
 update vc_live_internal.live_bot_runs set signal_lease=null,signal_lease_until=null,
   signal_after=checked_at+interval '15 seconds' where id=b.id;

 reason:=p_decision->>'reason';
 if reason is null or length(reason) not between 1 and 300 then return 'STRATEGY_DECISION_INVALID'; end if;
 if p_decision->>'barClosedAt' is null then return 'STRATEGY_DATA_UNAVAILABLE'; end if;
 if jsonb_typeof(p_decision->'barClosedAt') is distinct from 'number'
   or (p_decision->>'barClosedAt') !~ '^[1-9][0-9]{12}$' then return 'STRATEGY_DECISION_INVALID'; end if;
 bar:=to_timestamp((p_decision->>'barClosedAt')::numeric/1000);
 if bar>checked_at or bar<checked_at-interval '5 hours' or
    (p_decision->>'barClosedAt')::bigint % (case b.strategy when 'HELIX' then 14400000 else 60000 end) <> 0
 then return 'STRATEGY_BAR_INVALID'; end if;

 o:=p_decision->'order';
 if o is not null then
  if jsonb_typeof(o) is distinct from 'object' or o->>'instrument' is distinct from b.base||'USDT'
     or o->>'action' is distinct from 'OPEN' or o->>'side' is null or o->>'side' not in ('BUY','SELL')
     or b.strategy<>'HELIX' and o->>'side'<>'BUY'
     or (o->>'leverage')::integer is distinct from b.leverage
     or jsonb_typeof(o->'expiresAt') is distinct from 'number'
     or exists(select 1 from unnest(array['quantity','limitPrice','stopPrice','maxLoss','maxNotional']) k
         where jsonb_typeof(o->k) is distinct from 'string'
          or coalesce(o->>k,'') !~ '^[0-9]{1,14}(\.[0-9]{1,18})?$'
          or (o->>k)::numeric<=0)
    then return 'STRATEGY_ORDER_INVALID'; end if;
  expires:=to_timestamp((o->>'expiresAt')::numeric/1000);
  if expires not between checked_at and checked_at+interval '15 seconds'
    or bar<checked_at-(case b.strategy when 'HELIX' then interval '2 minutes' else interval '65 seconds' end)
    or (o->>'quantity')::numeric*(o->>'limitPrice')::numeric>(o->>'maxNotional')::numeric then
   return 'STRATEGY_ORDER_STALE'; end if;
  if exists(select 1 from vc_live_internal.binance_futures_positions p
      where p.account_id=a.id and p.completed_at is null) then return 'STRATEGY_POSITION_UNSETTLED'; end if;
 end if;
 insert into vc_live_internal.binance_futures_strategy_decisions(run_id,revision,strategy_version,bar_closed_at,reason)
  values(b.id,b.revision,r.strategy_version,bar,reason)
  on conflict(run_id,strategy_version,bar_closed_at) do nothing returning id into decision_id;
 if not found then return 'STRATEGY_BAR_ALREADY_EVALUATED'; end if;
 if o is null then return 'STRATEGY_WAIT'; end if;

 insert into vc_live_internal.perpetual_jobs
  (owner_id,account_id,venue,base,decision_id,account_version,credential_fingerprint,side,action,quantity,limit_price,
   stop_price,leverage,max_notional,max_loss,expires_at,dispatch_authorized,bot_run_id,bot_revision,bot_strategy_version)
  values(b.owner_id,b.account_id,'binance',b.base,decision_id,a.updated_at,a.credential_fingerprint,o->>'side','OPEN',
   (o->>'quantity')::numeric,(o->>'limitPrice')::numeric,(o->>'stopPrice')::numeric,b.leverage,
   least((o->>'maxNotional')::numeric,b.max_notional,r.max_notional),
   least((o->>'maxLoss')::numeric,b.max_risk,r.max_risk),expires,true,b.id,b.revision,r.strategy_version)
  on conflict do nothing returning id into v_job_id;
 if v_job_id is null then return 'STRATEGY_QUEUE_BUSY'; end if;
 update vc_live_internal.binance_futures_strategy_decisions set job_id=v_job_id where id=decision_id;
 return 'STRATEGY_QUEUED';
exception when invalid_text_representation or numeric_value_out_of_range or datetime_field_overflow
 or check_violation then return 'STRATEGY_DECISION_INVALID';
end;
$$;

create function public.vc_live_take_futures_strategy()
returns jsonb language sql security invoker set search_path='' as $$
 select vc_live_internal.take_futures_strategy()
$$;
create function public.vc_live_save_futures_strategy(p_run uuid,p_lease uuid,p_revision integer,p_decision jsonb)
returns text language sql security invoker set search_path='' as $$
 select vc_live_internal.save_futures_strategy($1,$2,$3,$4)
$$;
do $$
declare signature text;
begin
 foreach signature in array array[
  'vc_live_internal.take_futures_strategy()','vc_live_internal.save_futures_strategy(uuid,uuid,integer,jsonb)',
  'public.vc_live_take_futures_strategy()','public.vc_live_save_futures_strategy(uuid,uuid,integer,jsonb)'
 ] loop
  execute 'revoke all on function '||signature||' from public,anon,authenticated,service_role';
  execute 'grant execute on function '||signature||' to service_role';
 end loop;
end;
$$;
commit;
