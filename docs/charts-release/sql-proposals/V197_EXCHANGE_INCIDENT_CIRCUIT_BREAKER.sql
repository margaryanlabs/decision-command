-- VETO Charts V197 exchange execution incident circuit breaker.
-- APPLY LABS2 consumer Charts z o m t q h w b k z v g b a x f z x v s ONLY.
-- No external trading privileges, no change to existing Paper or Intelligence.
-- Preconditions: V193..V196 migrations installed. Source LIVE certification unchanged.
begin;

create table if not exists public.vc_live_exchange_incidents(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null,
 account_id uuid not null,
 client_order_id text not null,
 code text not null check(code in (
  'ORDER_ID_MISMATCH',
  'EXCHANGE_ORDER_ID_MISMATCH',
  'INVALID_EXECUTED_QUANTITY',
  'FILL_REGRESSION',
  'LEDGER_OBSERVATION_REJECTED',
  'TERMINAL_FILL_CONFLICT',
  'INCONSISTENT_TERMINAL_RESULT',
  'RECONCILIATION_ACCOUNT_MISMATCH'
 )),
 occurrences integer not null default 1 check(occurrences between 1 and 1000000),
 first_seen timestamptz not null default clock_timestamp(),
 last_seen timestamptz not null default clock_timestamp(),
 resolved_at timestamptz,
 constraint vc_live_incident_owner_account_fk foreign key(account_id,owner_id)
  references public.vc_live_exchange_accounts(id,owner_id),
 constraint vc_live_incident_owner_order_fk foreign key(owner_id,client_order_id)
  references public.vc_live_order_intents(owner_id,client_order_id),
 unique(owner_id,account_id,client_order_id,code)
);
create index if not exists vc_live_incidents_unresolved
 on public.vc_live_exchange_incidents(owner_id,account_id,last_seen desc)
 where resolved_at is null;
alter table public.vc_live_exchange_incidents enable row level security;
revoke all on public.vc_live_exchange_incidents from public,anon,authenticated;
grant select,insert,update on public.vc_live_exchange_incidents to service_role;

create or replace function public.vc_live_report_exchange_incident(
 p_owner_id uuid,p_account_id uuid,
 p_client_order_id text,p_code text
) returns text
language plpgsql security invoker set search_path=''
as $$
declare
 a public.vc_live_exchange_accounts%rowtype;
begin
 if p_owner_id is null or p_account_id is null or
    p_client_order_id is null or p_code is null or
    p_client_order_id !~ '^veto_[A-Za-z0-9_-]{8,24}$' or
    p_code not in ('ORDER_ID_MISMATCH','EXCHANGE_ORDER_ID_MISMATCH',
      'INVALID_EXECUTED_QUANTITY','FILL_REGRESSION',
      'LEDGER_OBSERVATION_REJECTED','TERMINAL_FILL_CONFLICT',
      'INCONSISTENT_TERMINAL_RESULT','RECONCILIATION_ACCOUNT_MISMATCH')
 then return 'INVALID_INCIDENT'; end if;
 select * into a from public.vc_live_exchange_accounts
  where owner_id=p_owner_id and id=p_account_id for update;
 if not found then return 'ACCOUNT_MISSING'; end if;
 if not exists(select 1 from public.vc_live_order_intents
     where owner_id=p_owner_id and account_id=p_account_id and
      client_order_id=p_client_order_id)
 then return 'ORDER_MISSING'; end if;
 insert into public.vc_live_exchange_incidents
    (owner_id,account_id,client_order_id,code)
 values(p_owner_id,p_account_id,p_client_order_id,p_code)
 on conflict(owner_id,account_id,client_order_id,code)
 do update set occurrences=least(public.vc_live_exchange_incidents.occurrences+1,1000000),
               last_seen=clock_timestamp(),resolved_at=null;
 update public.vc_live_exchange_accounts
 set status='PAUSED',updated_at=clock_timestamp()
 where id=p_account_id and owner_id=p_owner_id
 and status in ('TESTNET_ACTIVE','LIVE_APPROVED');
 return 'INCIDENT_RECORDED_ACCOUNT_PAUSED';
end;
$$;
revoke all on function public.vc_live_report_exchange_incident(
 uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.vc_live_report_exchange_incident(
 uuid,uuid,text,text) to service_role;

-- Reassert database-side incident veto in BOTH independent trading gates.
create or replace function public.vc_live_reserve_spot_order(
 p_owner_id uuid, p_account_id uuid, p_client_order_id text,
 p_decision_id uuid, p_symbol text, p_side text,
 p_quantity numeric, p_limit_price numeric, p_notional_usdt numeric
) returns text language plpgsql security invoker set search_path='' as $$
declare
 a public.vc_live_exchange_accounts%rowtype;
 spent numeric;
 recent_count integer;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('vc_live:'||p_owner_id::text));
 select * into a from public.vc_live_exchange_accounts
  where id=p_account_id and owner_id=p_owner_id for update;
 if not found then return 'ACCOUNT_MISSING'; end if;
 if a.status not in ('TESTNET_ACTIVE','LIVE_APPROVED') then return 'ACCOUNT_NOT_APPROVED'; end if;
 if exists(select 1 from public.vc_live_exchange_incidents
    where owner_id=p_owner_id and account_id=p_account_id and resolved_at is null)
 then return 'UNRESOLVED_EXCHANGE_INCIDENT'; end if;
 if p_client_order_id !~ '^veto_[A-Za-z0-9_-]{8,24}$'
  or p_decision_id is null or p_symbol not in ('BTCUSDT','ETHUSDT','SOLUSDT')
  or p_side not in ('BUY','SELL') or p_quantity<=0 or p_limit_price<=0
  or p_notional_usdt<5 or p_notional_usdt>25
  or abs(p_quantity*p_limit_price-p_notional_usdt)>0.0000001
 then return 'POLICY_DENIED'; end if;
 if exists(select 1 from public.vc_live_order_intents
    where owner_id=p_owner_id and client_order_id=p_client_order_id)
 then return 'DUPLICATE'; end if;
 select coalesce(sum(reserved_notional_usdt),0) into spent
 from public.vc_live_order_intents
 where owner_id=p_owner_id and created_at >=
   date_trunc('day',clock_timestamp() at time zone 'UTC') at time zone 'UTC'
   and state <> 'REJECTED';
 if spent+p_notional_usdt>100 then return 'DAILY_LIMIT'; end if;
 select count(*) into recent_count from public.vc_live_order_intents
  where owner_id=p_owner_id and created_at > clock_timestamp()-interval '20 seconds';
 if recent_count>0 then return 'COOLDOWN'; end if;
 insert into public.vc_live_order_intents
  (owner_id,account_id,venue,mode,client_order_id,decision_id,symbol,
   side,quantity,limit_price,reserved_notional_usdt)
 values(p_owner_id,p_account_id,a.venue,a.mode,p_client_order_id,p_decision_id,
        p_symbol,p_side,p_quantity,p_limit_price,p_notional_usdt)
 on conflict (owner_id,client_order_id) do nothing;
 if not found then return 'DUPLICATE'; end if;
 return 'RESERVED';
end;
$$;
create or replace function public.vc_live_claim_spot_dispatch(
 p_owner_id uuid,
 p_account_id uuid,
 p_client_order_id text,
 p_credential_fingerprint text
) returns text
language plpgsql security invoker set search_path=''
as $$
declare
 a public.vc_live_exchange_accounts%rowtype;
 o public.vc_live_order_intents%rowtype;
begin
 if p_owner_id is null or p_account_id is null or
    p_client_order_id is null or p_credential_fingerprint is null or
    p_client_order_id !~ '^veto_[A-Za-z0-9_-]{8,24}$' or
    length(p_credential_fingerprint)<>64
 then return 'INVALID_DISPATCH'; end if;

 -- A pause/revoke UPDATE locks the exact same account row. Whichever transaction
 -- takes the account lock first determines dispatch eligibility.
 select * into a from public.vc_live_exchange_accounts
 where id=p_account_id and owner_id=p_owner_id for update;
 if not found then return 'ACCOUNT_MISSING'; end if;
 if not ((a.mode='testnet' and a.status='TESTNET_ACTIVE') or
         (a.mode='live' and a.status='LIVE_APPROVED'))
 then return 'ACCOUNT_PAUSED_OR_NOT_APPROVED'; end if;
 if a.credential_fingerprint<>p_credential_fingerprint or
    a.encrypted_credentials is null
 then return 'EXCHANGE_KEY_CHANGED'; end if;
 if exists(select 1 from public.vc_live_exchange_incidents
    where owner_id=p_owner_id and account_id=p_account_id and resolved_at is null)
 then return 'UNRESOLVED_EXCHANGE_INCIDENT'; end if;

 select * into o from public.vc_live_order_intents
 where owner_id=p_owner_id and account_id=p_account_id and
 client_order_id=p_client_order_id for update;
 if not found then return 'ORDER_NOT_FOUND'; end if;
 if o.state<>'RESERVED' then return 'ORDER_ALREADY_DISPATCHED_OR_TERMINAL'; end if;
 if o.venue<>a.venue or o.mode<>a.mode then return 'ORDER_ACCOUNT_MISMATCH'; end if;

 update public.vc_live_order_intents
 set state='DISPATCHING',updated_at=clock_timestamp()
 where id=o.id;
 return 'CLAIMED';
end;
$$;

commit;
