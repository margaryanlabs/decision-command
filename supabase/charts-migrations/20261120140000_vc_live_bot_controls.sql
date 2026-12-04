begin;

-- Platform approval and customer consent are distinct. The service role
-- cannot grant a platform release or insert evidence by direct table write.
create table vc_live_internal.bot_market_releases (
 id uuid primary key default gen_random_uuid(),
 venue text not null check (venue in ('binance','bybit','okx','hyperliquid')),
 market text not null check (market in ('spot','futures')),
 strategy text not null check (strategy in ('HELIX','VELOCITY','RANGE_BREAK','MEAN_RETURN','GUARDED_FUSION')),
 strategy_version text not null check (strategy_version ~ '^[A-Za-z0-9._-]{1,80}$'),
 evidence_sha text not null check (evidence_sha ~ '^[a-f0-9]{64}$'),
 evidence_checks text[] not null check (evidence_checks @> array[
  'mainnet_account','mainnet_lifecycle','native_protection','position_accounting','worker_recovery','tenant_isolation','render_egress'
 ]),
 approved_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null check (isfinite(expires_at) and expires_at>approved_at),
 revoked_at timestamptz,
 max_notional numeric(18,8) not null check (max_notional between 5 and 1000000),
 max_risk numeric(18,8) not null check (max_risk between 0.01 and max_notional),
 max_leverage integer not null check (max_leverage between 1 and 25 and (market<>'spot' or max_leverage=1)),
 unique(venue,market,strategy,strategy_version)
);

create table vc_live_internal.live_bot_runs (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null,
 account_id uuid not null,
 market text not null check (market in ('spot','futures')),
 base text not null check (base in ('BTC','ETH','SOL')),
 strategy text not null check (strategy in ('HELIX','VELOCITY','RANGE_BREAK','MEAN_RETURN','GUARDED_FUSION')),
 state text not null default 'DRAFT' check (state in ('DRAFT','RUNNING','PAUSED','STOPPED','EMERGENCY')),
 revision integer not null default 1 check (revision>0),
 capital numeric(18,8) not null check (capital between 5 and 1000000),
 max_notional numeric(18,8) not null check (max_notional between 5 and 1000000),
 max_risk numeric(18,8) not null check (max_risk between 0.01 and capital),
 max_daily_loss numeric(18,8) not null check (max_daily_loss between max_risk and capital),
 max_drawdown numeric(18,8) not null check (max_drawdown between max_daily_loss and capital),
 leverage integer not null check (leverage between 1 and 25 and (market<>'spot' or leverage=1)),
 stop_bps integer not null check (stop_bps between 10 and 3000),
 take_profit_bps integer not null check (take_profit_bps between 10 and 10000),
 release_id uuid references vc_live_internal.bot_market_releases(id),
 credential_fingerprint text,
 account_version timestamptz,
 consented_at timestamptz,
 updated_at timestamptz not null default clock_timestamp(),
 foreign key(account_id,owner_id) references public.vc_live_exchange_accounts(id,owner_id),
 unique(account_id,market),
 check (max_notional<=capital*leverage),
 check (state<>'RUNNING' or (release_id is not null and credential_fingerprint is not null
        and account_version is not null and consented_at is not null))
);

-- Introduced separately from bot control. A signed account verifier issues
-- one receipt per permission and binds it to the key version and venue UID.
create table vc_live_internal.live_bot_trade_receipts (
 account_id uuid not null references public.vc_live_exchange_accounts(id),
 market text not null check (market in ('spot','futures')),
 venue text not null check (venue in ('binance','bybit','okx')),
 venue_identity text not null check (venue_identity ~ '^[a-f0-9]{64}$'),
 credential_fingerprint text not null check (credential_fingerprint ~ '^[a-f0-9]{64}$'),
 verified_at timestamptz not null default clock_timestamp(),
 primary key(account_id,market),
 unique(venue,market,venue_identity)
);

create table vc_live_internal.live_bot_risk_receipts (
 run_id uuid primary key references vc_live_internal.live_bot_runs(id),
 revision integer not null,
 observed_at timestamptz not null,
 trading_day date not null,
 equity numeric(18,8) not null check (equity between 0 and 1000000),
 peak_equity numeric(18,8) not null check (peak_equity between equity and 1000000),
 day_loss numeric(18,8) not null check (day_loss between 0 and 1000000),
 position_notional numeric(18,8) not null check (position_notional between 0 and 1000000),
 position_qty numeric(32,18) not null check (abs(position_qty)<1000000),
 check ((position_qty=0)=(position_notional=0))
);

do $$
declare relation text;
begin
 foreach relation in array array['bot_market_releases','live_bot_runs','live_bot_trade_receipts','live_bot_risk_receipts'] loop
  execute 'alter table vc_live_internal.'||relation||' enable row level security';
  execute 'revoke all on vc_live_internal.'||relation||' from public,anon,authenticated,service_role';
 end loop;
end
$$;

create function vc_live_internal.bot_run_view(b vc_live_internal.live_bot_runs)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',b.id,'accountId',b.account_id,'market',b.market,'base',b.base,
  'strategy',b.strategy,'state',b.state,'revision',b.revision,'capital',b.capital::text,
  'maxNotional',b.max_notional::text,'maxRisk',b.max_risk::text,'maxDailyLoss',b.max_daily_loss::text,
  'maxDrawdown',b.max_drawdown::text,'leverage',b.leverage,'stopBps',b.stop_bps,
  'takeProfitBps',b.take_profit_bps,'updatedAt',b.updated_at,'releaseId',b.release_id)
$$;

create function vc_live_internal.read_live_bot_runs(p_owner uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(vc_live_internal.bot_run_view(b) || jsonb_build_object(
  'executionStatus',case when b.state<>'RUNNING' then b.state
   when a.status<>'LIVE_APPROVED' or a.updated_at is distinct from b.account_version then 'ACCOUNT_CHANGED'
   when r.id is null or r.revoked_at is not null or r.expires_at<=statement_timestamp() then 'RELEASE_UNAVAILABLE'
   when f.run_id is null or f.revision<>b.revision
     or f.observed_at<statement_timestamp()-interval '5 seconds' then 'AWAITING_RISK_EVIDENCE'
   else 'ARMED' end) order by b.updated_at desc),'[]'::jsonb)
 from vc_live_internal.live_bot_runs b
 join public.vc_live_exchange_accounts a on a.id=b.account_id and a.owner_id=b.owner_id
 left join vc_live_internal.bot_market_releases r on r.id=b.release_id
 left join vc_live_internal.live_bot_risk_receipts f on f.run_id=b.id
 where b.owner_id=p_owner
$$;

create function vc_live_internal.control_live_bot(
 p_owner uuid,p_account uuid,p_market text,p_operation text,p_revision integer,p_terms jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 a public.vc_live_exchange_accounts%rowtype;
 b vc_live_internal.live_bot_runs%rowtype;
 r vc_live_internal.bot_market_releases%rowtype;
 m vc_live_internal.spot_automation_mandates%rowtype;
 operation_state text;
 checked_at timestamptz;
 field text;
begin
 if p_owner is null or p_account is null or p_market is null or p_market not in ('spot','futures')
 or p_operation is null or p_operation not in ('configure','start','pause','stop','emergency','reset-emergency') or p_revision is null then
  return jsonb_build_object('code','INVALID_BOT_REQUEST');
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('vc_live:'||p_owner::text));
 select * into a from public.vc_live_exchange_accounts
  where id=p_account and owner_id=p_owner and mode='live' for update;
 if not found then return jsonb_build_object('code','BOT_ACCOUNT_NOT_FOUND'); end if;
 select * into b from vc_live_internal.live_bot_runs
  where account_id=a.id and market=p_market for update;
 if p_operation<>'emergency' and coalesce(b.revision,0)<>p_revision then
  return jsonb_build_object('code','BOT_REVISION_CHANGED');
 end if;
 checked_at:=clock_timestamp();

 if p_operation='configure' then
  if a.status not in ('LIVE_PENDING','LIVE_APPROVED') then
   return jsonb_build_object('code','BOT_ACCOUNT_UNAVAILABLE');
  end if;
  if b.state in ('RUNNING','PAUSED','EMERGENCY') or
   exists(select 1 from public.vc_live_order_intents o where o.account_id=a.id and o.mode='live'
     and o.state in ('RESERVED','DISPATCHING','UNKNOWN','ACKNOWLEDGED','OPEN','PARTIALLY_FILLED')) or
   exists(select 1 from vc_live_internal.perpetual_jobs j where j.account_id=a.id
     and j.state in ('QUEUED','CLAIMED','DISPATCHING','UNKNOWN','ACKNOWLEDGED','OPEN','PARTIAL')) or
   exists(select 1 from vc_live_internal.live_bot_risk_receipts f where f.run_id=b.id
     and f.position_qty<>0) then
   return jsonb_build_object('code','BOT_SETTLEMENT_REQUIRED');
  end if;
  if jsonb_typeof(p_terms) is distinct from 'object'
   or p_terms->>'base' is null or p_terms->>'base' not in ('BTC','ETH','SOL')
   or p_terms->>'strategy' is null or p_terms->>'strategy' not in
    ('HELIX','VELOCITY','RANGE_BREAK','MEAN_RETURN','GUARDED_FUSION') then
   return jsonb_build_object('code','INVALID_BOT_TERMS');
  end if;
  if (p_terms->>'strategy'='HELIX' and not (p_terms @> '{"helixAccess":true}'::jsonb)) then
   return jsonb_build_object('code','HELIX_ACCESS_REQUIRED');
  end if;
  foreach field in array array['capital','maxNotional','maxRisk','maxDailyLoss','maxDrawdown'] loop
   if jsonb_typeof(p_terms->field) is distinct from 'string'
    or (p_terms->>field) !~ '^[0-9]{1,7}(\.[0-9]{1,8})?$' then
     return jsonb_build_object('code','INVALID_BOT_TERMS');
   end if;
  end loop;
  foreach field in array array['leverage','stopBps','takeProfitBps'] loop
   if jsonb_typeof(p_terms->field) is distinct from 'number'
    or (p_terms->>field) !~ '^[0-9]{1,5}$' then
     return jsonb_build_object('code','INVALID_BOT_TERMS');
   end if;
  end loop;
  begin
   insert into vc_live_internal.live_bot_runs(owner_id,account_id,market,base,strategy,capital,
    max_notional,max_risk,max_daily_loss,max_drawdown,leverage,stop_bps,take_profit_bps)
   values(p_owner,p_account,p_market,p_terms->>'base',p_terms->>'strategy',(p_terms->>'capital')::numeric,
    (p_terms->>'maxNotional')::numeric,(p_terms->>'maxRisk')::numeric,(p_terms->>'maxDailyLoss')::numeric,
    (p_terms->>'maxDrawdown')::numeric,(p_terms->>'leverage')::integer,(p_terms->>'stopBps')::integer,
    (p_terms->>'takeProfitBps')::integer)
   on conflict(account_id,market) do update set base=excluded.base,strategy=excluded.strategy,capital=excluded.capital,
    max_notional=excluded.max_notional,max_risk=excluded.max_risk,max_daily_loss=excluded.max_daily_loss,
    max_drawdown=excluded.max_drawdown,leverage=excluded.leverage,stop_bps=excluded.stop_bps,
    take_profit_bps=excluded.take_profit_bps,revision=live_bot_runs.revision+1,updated_at=checked_at,
    state='DRAFT',release_id=null,credential_fingerprint=null,account_version=null,consented_at=null
   returning * into b;
  exception when check_violation or numeric_value_out_of_range then
   return jsonb_build_object('code','INVALID_BOT_TERMS');
  end;
 elsif b.id is null then
  return jsonb_build_object('code','BOT_NOT_FOUND');
 elsif p_operation='start' then
  if b.state not in ('DRAFT','PAUSED','STOPPED') or not (coalesce(p_terms,'{}') @> '{"consent":true}'::jsonb)
   or (b.strategy='HELIX' and not (p_terms @> '{"helixAccess":true}'::jsonb)) then
   return jsonb_build_object('code','BOT_CONSENT_REQUIRED');
  end if;
  if a.status not in ('LIVE_PENDING','LIVE_APPROVED') then
   return jsonb_build_object('code','BOT_ACCOUNT_UNAVAILABLE');
  end if;
  select * into r from vc_live_internal.bot_market_releases
   where venue=a.venue and market=p_market and strategy=b.strategy
    and id::text=p_terms->>'releaseId' and approved_at<=checked_at and expires_at>checked_at and revoked_at is null
   for share;
  if not found then return jsonb_build_object('code','BOT_PLATFORM_RELEASE_REQUIRED'); end if;
  if b.max_notional>r.max_notional or b.max_risk>r.max_risk or b.leverage>r.max_leverage then
   return jsonb_build_object('code','BOT_RELEASE_RISK_LIMIT');
  end if;
  if not exists(select 1 from vc_live_internal.live_bot_trade_receipts t where t.account_id=a.id
    and t.market=p_market and t.venue=a.venue and t.credential_fingerprint=a.credential_fingerprint
    and t.verified_at between checked_at-interval '24 hours' and checked_at) then
   return jsonb_build_object('code','BOT_TRADE_PERMISSION_REQUIRED');
  end if;
  if p_market='spot' then
   select * into m from vc_live_internal.spot_automation_mandates where owner_id=p_owner and account_id=a.id
    and credential_fingerprint=a.credential_fingerprint and revoked_at is null
    and symbol=b.base||'USDT' and product=case when b.strategy='HELIX' then 'helix' else 'veto' end;
   if a.venue<>'binance' or not found or b.max_notional>m.max_notional or m.daily_notional>b.capital then
    return jsonb_build_object('code','BOT_VENUE_MANDATE_REQUIRED');
   end if;
  end if;
  if a.status='LIVE_PENDING' then
   update public.vc_live_exchange_accounts set status='LIVE_APPROVED',updated_at=checked_at
    where id=a.id returning * into a;
  end if;
  if p_market='spot' then
   insert into vc_live_internal.spot_automation_releases
     (mandate_id,strategy_version,account_updated_at,operator_ref,expires_at)
    values(m.id,r.strategy_version,a.updated_at,r.id::text,r.expires_at)
    on conflict(mandate_id) do update set strategy_version=excluded.strategy_version,
     account_updated_at=excluded.account_updated_at,operator_ref=excluded.operator_ref,
     expires_at=excluded.expires_at,revoked_at=null;
  end if;
  update vc_live_internal.live_bot_runs set state='RUNNING',release_id=r.id,
   credential_fingerprint=a.credential_fingerprint,account_version=a.updated_at,consented_at=checked_at,
   revision=revision+1,updated_at=checked_at where id=b.id returning * into b;
 elsif p_operation='reset-emergency' then
  if b.state<>'EMERGENCY' or not (coalesce(p_terms,'{}') @> '{"settlementAcknowledged":true}'::jsonb)
   or exists(select 1 from public.vc_live_order_intents o where o.account_id=a.id and o.mode='live'
     and o.state in ('RESERVED','DISPATCHING','UNKNOWN','ACKNOWLEDGED','OPEN','PARTIALLY_FILLED'))
   or exists(select 1 from vc_live_internal.perpetual_jobs j where j.account_id=a.id
     and j.state in ('DISPATCHING','UNKNOWN','ACKNOWLEDGED','OPEN','PARTIAL'))
   or exists(select 1 from vc_live_internal.live_bot_risk_receipts f where f.run_id=b.id and f.position_qty<>0)
   or (
    (exists(select 1 from vc_live_internal.spot_pilot_approvals p
      join vc_live_internal.spot_pilot_dispatch_claims c on c.approval_id=p.id where p.bot_run_id=b.id)
      or exists(select 1 from vc_live_internal.perpetual_jobs j where j.bot_run_id=b.id
        and j.dispatch_lease_token is not null))
    and not exists(select 1 from vc_live_internal.live_bot_risk_receipts f where f.run_id=b.id
      and f.revision=b.revision and f.position_qty=0 and f.observed_at between checked_at-interval '5 seconds' and checked_at)
   ) then
   return jsonb_build_object('code','BOT_SETTLEMENT_REQUIRED');
  end if;
  update vc_live_internal.live_bot_runs set state='STOPPED',revision=revision+1,updated_at=checked_at,
   release_id=null,consented_at=null where id=b.id returning * into b;
 else
  operation_state:=case p_operation when 'pause' then 'PAUSED' when 'stop' then 'STOPPED' else 'EMERGENCY' end;
  if b.state='EMERGENCY' and p_operation<>'emergency' then
   return jsonb_build_object('code','BOT_EMERGENCY_LATCHED');
  end if;
  if b.state=operation_state then
   return jsonb_build_object('code','BOT_SAVED','run',vc_live_internal.bot_run_view(b));
  end if;
  if p_operation='pause' and b.state<>'RUNNING' then
   return jsonb_build_object('code','BOT_NOT_RUNNING');
  end if;
  update vc_live_internal.live_bot_runs set state=operation_state,
   revision=revision+1,updated_at=checked_at where id=b.id returning * into b;
 end if;
 return jsonb_build_object('code','BOT_SAVED','run',vc_live_internal.bot_run_view(b));
end;
$$;

-- A dedicated rollup produces risk receipts from exchange facts. A fresh
-- receipt is required at dispatch. Browser/API callers cannot write them.
create function vc_live_internal.assert_live_bot_dispatch(
 p_owner uuid,p_account uuid,p_market text,p_base text,p_version text,p_run uuid,p_revision integer,
 p_side text,p_effect text,p_quantity numeric,p_limit numeric,p_max_loss numeric,p_leverage integer,p_stop numeric
) returns void language plpgsql security definer set search_path='' as $$
declare
 a public.vc_live_exchange_accounts%rowtype;
 b vc_live_internal.live_bot_runs%rowtype;
 r vc_live_internal.bot_market_releases%rowtype;
 f vc_live_internal.live_bot_risk_receipts%rowtype;
 checked_at timestamptz;
begin
 select * into a from public.vc_live_exchange_accounts where id=p_account and owner_id=p_owner for update;
 select * into b from vc_live_internal.live_bot_runs
  where id=p_run and account_id=p_account and owner_id=p_owner and market=p_market for update;
 checked_at:=clock_timestamp();
 if not found or b.state<>'RUNNING' or b.revision is distinct from p_revision
   or b.base is distinct from p_base or a.status is distinct from 'LIVE_APPROVED'
   or b.account_version is distinct from a.updated_at or b.credential_fingerprint is distinct from a.credential_fingerprint then
  raise exception 'BOT_CLIENT_CONSENT_REQUIRED' using errcode='23514';
 end if;
 select * into r from vc_live_internal.bot_market_releases where id=b.release_id
  and strategy=b.strategy and venue=a.venue and market=p_market and strategy_version=p_version
  and approved_at<=checked_at and expires_at>checked_at and revoked_at is null for share;
 if not found then raise exception 'BOT_PLATFORM_RELEASE_REQUIRED' using errcode='23514'; end if;
 if not exists(select 1 from vc_live_internal.live_bot_trade_receipts t where t.account_id=a.id
    and t.market=p_market and t.venue=a.venue and t.credential_fingerprint=a.credential_fingerprint
    and t.verified_at between checked_at-interval '24 hours' and checked_at) then
  raise exception 'BOT_TRADE_PERMISSION_REQUIRED' using errcode='23514';
 end if;
 select * into f from vc_live_internal.live_bot_risk_receipts where run_id=b.id for share;
 checked_at:=clock_timestamp();
 if not found or f.revision<>b.revision or f.observed_at not between checked_at-interval '5 seconds' and checked_at
  or f.trading_day<>(checked_at at time zone 'UTC')::date then
  raise exception 'BOT_RISK_EVIDENCE_REQUIRED' using errcode='23514';
 end if;
 if p_quantity is null or p_quantity<=0 or p_limit is null or p_limit<=0 then
  raise exception 'BOT_RISK_LIMIT_EXCEEDED' using errcode='23514';
 end if;
 if p_effect='CLOSE' then
  if f.position_qty=0 or p_quantity>abs(f.position_qty)
    or p_side is distinct from (case when f.position_qty>0 then 'SELL' else 'BUY' end) then
   raise exception 'BOT_EXIT_EXCEEDS_OWNED_POSITION' using errcode='23514';
  end if;
  return;
 end if;
 if p_effect is distinct from 'OPEN' or p_leverage is distinct from b.leverage
    or p_quantity*p_limit>least(b.max_notional,r.max_notional,b.capital*p_leverage,f.equity*p_leverage)
    or p_max_loss>least(b.max_risk,r.max_risk) or p_max_loss<=0 or p_max_loss is null
    or (p_market='futures' and (p_stop is null or abs(p_stop-p_limit)*10000>p_limit*b.stop_bps))
    or f.position_qty<>0 or f.day_loss+p_max_loss>b.max_daily_loss
    or f.peak_equity-f.equity+p_max_loss>b.max_drawdown then
  raise exception 'BOT_RISK_LIMIT_EXCEEDED' using errcode='23514';
 end if;
end;
$$;

alter table vc_live_internal.spot_pilot_approvals
 add column bot_run_id uuid references vc_live_internal.live_bot_runs(id),
 add column bot_revision integer;
alter table vc_live_internal.perpetual_jobs
 add column bot_run_id uuid references vc_live_internal.live_bot_runs(id),
 add column bot_revision integer,
 add column bot_strategy_version text,
 add column dispatch_lease_token uuid;

create function vc_live_internal.bind_spot_bot_approval()
returns trigger language plpgsql security definer set search_path='' as $$
declare b vc_live_internal.live_bot_runs%rowtype;
begin
 if new.automation_mandate_id is null then return new; end if;
 select * into b from vc_live_internal.live_bot_runs where owner_id=new.owner_id and account_id=new.account_id
  and market='spot' and base||'USDT'=new.symbol and state='RUNNING';
 if not found then return null; end if;
 new.bot_run_id:=b.id;
 new.bot_revision:=b.revision;
 return new;
end;
$$;
create trigger vc_bind_spot_bot_approval before insert on vc_live_internal.spot_pilot_approvals
 for each row execute function vc_live_internal.bind_spot_bot_approval();

create function vc_live_internal.check_spot_bot_dispatch()
returns trigger language plpgsql security definer set search_path='' as $$
declare p vc_live_internal.spot_pilot_approvals%rowtype;
begin
 select * into p from vc_live_internal.spot_pilot_approvals where id=new.approval_id;
 if p.automation_mandate_id is null then return new; end if;
 -- Bound adverse loss conservatively by full unlevered notional until the
 -- native exit is installed and reconciled by the position service.
 perform vc_live_internal.assert_live_bot_dispatch(p.owner_id,p.account_id,'spot',left(p.symbol,-4),
  p.automation_strategy_version,p.bot_run_id,p.bot_revision,p.side,
  case when p.side='BUY' then 'OPEN' else 'CLOSE' end,p.quantity,p.limit_price,p.quantity*p.limit_price,1,null);
 return new;
end;
$$;
create trigger vc_check_spot_bot_dispatch before insert on vc_live_internal.spot_pilot_dispatch_claims
 for each row execute function vc_live_internal.check_spot_bot_dispatch();

create function vc_live_internal.check_perp_bot_dispatch()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.state<>'DISPATCHING' or old.state='DISPATCHING' then return new; end if;
 perform vc_live_internal.assert_live_bot_dispatch(new.owner_id,new.account_id,'futures',new.base,
  new.bot_strategy_version,new.bot_run_id,new.bot_revision,new.side,new.action,
  new.quantity,new.limit_price,new.max_loss,new.leverage,new.stop_price);
 new.dispatch_lease_token:=new.lease_token;
 return new;
end;
$$;
create trigger vc_check_perp_bot_dispatch before update of state on vc_live_internal.perpetual_jobs
 for each row execute function vc_live_internal.check_perp_bot_dispatch();

create function vc_live_internal.issue_bot_trade_receipt(
 p_owner uuid,p_account uuid,p_market text,p_expected_fingerprint text,p_identity text
) returns boolean language plpgsql security definer set search_path='' as $$
declare a public.vc_live_exchange_accounts%rowtype;
begin
 if p_market is null or p_market not in ('spot','futures') or p_identity is null
  or p_identity !~ '^[a-f0-9]{64}$' or p_expected_fingerprint is null then return false; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('vc_live:'||p_owner::text));
 select * into a from public.vc_live_exchange_accounts where id=p_account and owner_id=p_owner for update;
 if not found or a.mode<>'live' or a.status not in ('LIVE_PENDING','LIVE_APPROVED')
  or a.credential_fingerprint<>p_expected_fingerprint then return false; end if;
 insert into vc_live_internal.live_bot_trade_receipts(account_id,market,venue,venue_identity,credential_fingerprint)
 values(a.id,p_market,a.venue,p_identity,a.credential_fingerprint)
 on conflict(account_id,market) do update set venue_identity=excluded.venue_identity,
  credential_fingerprint=excluded.credential_fingerprint,verified_at=clock_timestamp();
 return true;
exception when unique_violation then return false;
end;
$$;

create function vc_live_internal.store_binance_futures_key(
 p_owner uuid,p_ciphertext text,p_fingerprint text,p_identity text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.vc_live_exchange_accounts%rowtype;
begin
 if p_owner is null or p_ciphertext is null or length(p_ciphertext) not between 60 and 2000
 or p_fingerprint is null or p_fingerprint !~ '^[a-f0-9]{64}$'
 or p_identity is null or p_identity !~ '^[a-f0-9]{64}$' then return null; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('vc_live:'||p_owner::text));
 select * into a from public.vc_live_exchange_accounts
  where owner_id=p_owner and venue='binance' and mode='live' for update;
 if found then
  if a.status<>'REVOKED' then return jsonb_build_object('code','MAINNET_CONNECTION_EXISTS'); end if;
  update public.vc_live_exchange_accounts set status='LIVE_PENDING',updated_at=clock_timestamp(),
   encrypted_credentials=p_ciphertext,credential_fingerprint=p_fingerprint where id=a.id returning * into a;
 else
  insert into public.vc_live_exchange_accounts(owner_id,venue,mode,status,encrypted_credentials,credential_fingerprint)
   values(p_owner,'binance','live','LIVE_PENDING',p_ciphertext,p_fingerprint) returning * into a;
 end if;
 if not vc_live_internal.issue_bot_trade_receipt(p_owner,a.id,'futures',p_fingerprint,p_identity) then
  raise exception 'BOT_TRADE_IDENTITY_IN_USE' using errcode='23505';
 end if;
 return jsonb_build_object('code','BOT_TRADE_KEY_VERIFIED','accountId',a.id);
exception when unique_violation then
 return jsonb_build_object('code','BOT_TRADE_IDENTITY_IN_USE');
end;
$$;

create function public.vc_live_store_binance_futures_key(
 p_owner uuid,p_ciphertext text,p_fingerprint text,p_identity text
) returns jsonb language sql security invoker set search_path='' as $$
 select vc_live_internal.store_binance_futures_key($1,$2,$3,$4)
$$;

create function public.vc_live_issue_bot_trade_receipt(
 p_owner uuid,p_account uuid,p_market text,p_expected_fingerprint text,p_identity text
) returns boolean language sql security invoker set search_path='' as $$
 select vc_live_internal.issue_bot_trade_receipt($1,$2,$3,$4,$5)
$$;

create function vc_live_internal.read_live_bot_releases(p_owner uuid,p_account uuid,p_market text)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'strategy',r.strategy,'version',r.strategy_version,
   'maxNotional',r.max_notional::text,'maxRisk',r.max_risk::text,'maxLeverage',r.max_leverage,
   'expiresAt',r.expires_at) order by r.approved_at desc,r.id),'[]'::jsonb)
 from public.vc_live_exchange_accounts a join vc_live_internal.bot_market_releases r on r.venue=a.venue
 where a.id=p_account and a.owner_id=p_owner and a.mode='live'
   and a.status in ('LIVE_APPROVED','LIVE_PENDING') and r.market=p_market
   and r.approved_at<=statement_timestamp() and r.expires_at>statement_timestamp() and r.revoked_at is null
$$;

create function public.vc_live_read_bot_releases(p_owner uuid,p_account uuid,p_market text)
returns jsonb language sql security invoker set search_path='' as $$
 select vc_live_internal.read_live_bot_releases($1,$2,$3)
$$;

-- New dispatch RPC names make a code/DB rollout mismatch fail closed.
create function public.vc_live_claim_managed_spot(
 p_owner_id uuid,p_account_id uuid,p_approval_id uuid,p_fingerprint text,p_intent jsonb
) returns text language sql security invoker set search_path='' as $$
 select public.vc_live_claim_binance_spot_pilot($1,$2,$3,$4,$5)
$$;
create function vc_live_internal.perp_update_managed_job(p_id uuid,p_lease uuid,p_step text,p_observation jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_step='unsent' then
  update vc_live_internal.perpetual_jobs set state='BLOCKED',reason='PREFLIGHT_EXPIRED_UNSENT',
   updated_at=clock_timestamp(),lease_token=null,lease_until=null
  where id=p_id and lease_token=p_lease and dispatch_lease_token=p_lease and lease_until>clock_timestamp()
   and state='DISPATCHING' and exchange_order_id is null and filled=0;
  return found;
 end if;
 return vc_live_internal.perp_update_job(p_id,p_lease,p_step,p_observation);
end;
$$;
create function public.vc_perp_update_managed_job(p_id uuid,p_lease uuid,p_step text,p_observation jsonb)
returns boolean language sql security invoker set search_path='' as $$
 select vc_live_internal.perp_update_managed_job($1,$2,$3,$4)
$$;

create function vc_live_internal.keep_bot_reconciliation_key()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status<>'REVOKED' and (new.credential_fingerprint,new.encrypted_credentials)
    is not distinct from (old.credential_fingerprint,old.encrypted_credentials) then return new; end if;
 if exists (
  select 1 from vc_live_internal.live_bot_runs b
  left join vc_live_internal.live_bot_risk_receipts f on f.run_id=b.id
  where b.account_id=old.id and (
    b.state in ('RUNNING','PAUSED') or f.position_qty<>0 or
    ((f.observed_at is null or f.observed_at<clock_timestamp()-interval '15 seconds')
     and (exists(select 1 from vc_live_internal.spot_pilot_approvals p
       join vc_live_internal.spot_pilot_dispatch_claims c on c.approval_id=p.id where p.bot_run_id=b.id)
       or exists(select 1 from vc_live_internal.perpetual_jobs j where j.bot_run_id=b.id
        and j.state in ('DISPATCHING','UNKNOWN','ACKNOWLEDGED','OPEN','PARTIAL','FILLED','PARTIAL_CANCELLED'))))
  )
 ) then raise exception 'BOT_SETTLEMENT_REQUIRED' using errcode='23514'; end if;
 return new;
end;
$$;
create trigger vc_keep_bot_reconciliation_key before update on public.vc_live_exchange_accounts
 for each row execute function vc_live_internal.keep_bot_reconciliation_key();

create function public.vc_live_read_bot_runs(p_owner uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select vc_live_internal.read_live_bot_runs($1)
$$;
create function public.vc_live_control_bot(p_owner uuid,p_account uuid,p_market text,p_operation text,p_revision integer,p_terms jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select vc_live_internal.control_live_bot($1,$2,$3,$4,$5,$6)
$$;

do $$
declare fn text;
begin
 foreach fn in array array[
  'vc_live_internal.bot_run_view(vc_live_internal.live_bot_runs)',
  'vc_live_internal.assert_live_bot_dispatch(uuid,uuid,text,text,text,uuid,integer,text,text,numeric,numeric,numeric,integer,numeric)',
  'vc_live_internal.bind_spot_bot_approval()','vc_live_internal.check_spot_bot_dispatch()',
  'vc_live_internal.check_perp_bot_dispatch()',
  'vc_live_internal.keep_bot_reconciliation_key()'
 ] loop
  execute 'revoke all on function '||fn||' from public,anon,authenticated,service_role';
 end loop;
 foreach fn in array array[
  'public.vc_live_claim_managed_spot(uuid,uuid,uuid,text,jsonb)',
  'public.vc_perp_update_managed_job(uuid,uuid,text,jsonb)',
  'vc_live_internal.perp_update_managed_job(uuid,uuid,text,jsonb)',
  'public.vc_live_store_binance_futures_key(uuid,text,text,text)',
  'vc_live_internal.store_binance_futures_key(uuid,text,text,text)',
  'public.vc_live_issue_bot_trade_receipt(uuid,uuid,text,text,text)',
  'vc_live_internal.issue_bot_trade_receipt(uuid,uuid,text,text,text)',
  'public.vc_live_read_bot_releases(uuid,uuid,text)','vc_live_internal.read_live_bot_releases(uuid,uuid,text)',
  'public.vc_live_read_bot_runs(uuid)','vc_live_internal.read_live_bot_runs(uuid)',
  'public.vc_live_control_bot(uuid,uuid,text,text,integer,jsonb)',
  'vc_live_internal.control_live_bot(uuid,uuid,text,text,integer,jsonb)'
 ] loop
  execute 'revoke all on function '||fn||' from public,anon,authenticated,service_role';
  execute 'grant execute on function '||fn||' to service_role';
 end loop;
end;
$$;
commit;
