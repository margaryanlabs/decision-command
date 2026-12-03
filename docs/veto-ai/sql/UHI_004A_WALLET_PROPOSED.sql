-- PROPOSED ONLY; consumer Charts Supabase, NOT Genesis and NOT institutional billing.
-- Apply only after dedicated QA and owner approval. No provider execution is enabled.
begin;
create schema uhi_private;
revoke all on schema uhi_private from public,anon,authenticated;
grant usage on schema uhi_private to service_role;

create table uhi_private.wallets (
 actor uuid primary key
);
create table uhi_private.lots (
 actor uuid not null references uhi_private.wallets(actor),
 lot_id uuid not null default gen_random_uuid(),
 source_key text not null check(char_length(source_key) between 1 and 200),
 kind text not null check(kind in ('welcome','monthly','purchased','promotional','refunded')),
 issued bigint not null check(issued between 1 and 10000000),
 available bigint not null check(available between 0 and issued),
 expires_at timestamptz,
 created_at timestamptz not null default clock_timestamp(),
 primary key(actor,lot_id), unique(actor,source_key),
 check(kind not in ('welcome','monthly') or expires_at is not null)
);
create unique index uhi_welcome_once on uhi_private.lots(actor) where kind='welcome';

create table uhi_private.requests (
 actor uuid not null references uhi_private.wallets(actor),
 request_id uuid not null,
 payload_sha256 text not null check(payload_sha256 ~ '^[a-f0-9]{64}$'),
 reserved bigint not null check(reserved between 1 and 10000000),
 actual bigint check(actual between 0 and reserved),
 receipt_sha256 text check(receipt_sha256 ~ '^[a-f0-9]{64}$'),
 state text not null default 'held' check(state in ('held','settled')),
 created_at timestamptz not null default clock_timestamp(),
 primary key(actor,request_id),
 check((state='held' and actual is null and receipt_sha256 is null)
 or (state='settled' and actual is not null and receipt_sha256 is not null))
);
create table uhi_private.allocations (
 actor uuid not null, request_id uuid not null, lot_id uuid not null,
 ordinal integer not null check(ordinal>0),
 held bigint not null check(held>0),
 primary key(actor,request_id,lot_id), unique(actor,request_id,ordinal),
 foreign key(actor,request_id) references uhi_private.requests(actor,request_id),
 foreign key(actor,lot_id) references uhi_private.lots(actor,lot_id)
);
create table uhi_private.ledger (
 event_id bigint generated always as identity primary key,
 actor uuid not null, lot_id uuid not null, request_id uuid,
 kind text not null check(kind in ('grant','reserve','charge','release')),
 amount bigint not null check(amount>0),
 created_at timestamptz not null default clock_timestamp(),
 foreign key(actor,lot_id) references uhi_private.lots(actor,lot_id),
 foreign key(actor,request_id) references uhi_private.requests(actor,request_id),
 check((kind='grant' and request_id is null) or (kind<>'grant' and request_id is not null))
);
-- No direct consumer access; even service_role uses narrow security-definer RPCs.
alter table uhi_private.wallets enable row level security;
alter table uhi_private.lots enable row level security;
alter table uhi_private.requests enable row level security;
alter table uhi_private.allocations enable row level security;
alter table uhi_private.ledger enable row level security;
revoke all on all tables in schema uhi_private from public,anon,authenticated,service_role;
revoke all on all sequences in schema uhi_private from public,anon,authenticated,service_role;

-- Trusted grants only. The caller MUST verify source entitlement/payment and
-- welcome eligibility before calling. No browser grants, no checkout hooks yet.
create function public.uhi_grant_credits(p_actor uuid,p_source text,p_kind text,
 p_amount bigint,p_expiry timestamptz) returns uuid
language plpgsql security definer set search_path='' as $$
declare l uhi_private.lots%rowtype;
begin
 if p_actor is null or p_source is null or char_length(p_source) not between 1 and 200
 or p_kind is null or p_kind not in ('welcome','monthly','purchased','promotional','refunded')
 or p_amount is null or p_amount not between 1 and 10000000
 or (p_kind in ('welcome','monthly') and p_expiry is null) then
  raise exception 'INVALID_GRANT';
 end if;
 insert into uhi_private.wallets(actor) values(p_actor) on conflict do nothing;
 perform 1 from uhi_private.wallets where actor=p_actor for update;
 select * into l from uhi_private.lots where actor=p_actor and source_key=p_source;
 if found then
  if l.kind<>p_kind or l.issued<>p_amount or l.expires_at is distinct from p_expiry then
   raise exception 'GRANT_KEY_CONFLICT';
  end if;
  return l.lot_id;
 end if;
 if p_expiry is not null and p_expiry<=clock_timestamp() then raise exception 'EXPIRED_GRANT'; end if;
 insert into uhi_private.lots(actor,source_key,kind,issued,available,expires_at)
 values(p_actor,p_source,p_kind,p_amount,p_amount,p_expiry) returning * into l;
 insert into uhi_private.ledger(actor,lot_id,kind,amount) values(p_actor,l.lot_id,'grant',p_amount);
 return l.lot_id;
end $$;

-- All wallet writes serialize on actor row. No partial reservation on failure.
create function public.uhi_reserve_credits(p_actor uuid,p_request uuid,p_hash text,p_amount bigint)
 returns text language plpgsql security definer set search_path='' as $$
declare r uhi_private.requests%rowtype; l uhi_private.lots%rowtype;
 remaining bigint; take_amount bigint; pos integer:=0; cutoff timestamptz;
begin
 if p_actor is null or p_request is null or p_hash is null or p_hash !~ '^[a-f0-9]{64}$'
 or p_amount is null or p_amount not between 1 and 10000000 then raise exception 'INVALID_RESERVATION'; end if;
 perform 1 from uhi_private.wallets where actor=p_actor for update;
 if not found then raise exception 'WALLET_UNAVAILABLE'; end if;
 select * into r from uhi_private.requests where actor=p_actor and request_id=p_request;
 if found then
  if r.payload_sha256<>p_hash or r.reserved<>p_amount then raise exception 'REQUEST_KEY_CONFLICT'; end if;
  -- Replay is not a new dispatch authorization.
  return 'replay_'||r.state;
 end if;
 cutoff:=clock_timestamp();
 insert into uhi_private.requests(actor,request_id,payload_sha256,reserved)
 values(p_actor,p_request,p_hash,p_amount);
 remaining:=p_amount;
 for l in select * from uhi_private.lots where actor=p_actor and available>0
 and (expires_at is null or expires_at>cutoff)
 order by expires_at nulls last,created_at,lot_id
 loop
  take_amount:=least(remaining,l.available); pos:=pos+1;
  update uhi_private.lots set available=available-take_amount where actor=p_actor and lot_id=l.lot_id;
  insert into uhi_private.allocations values(p_actor,p_request,l.lot_id,pos,take_amount);
  insert into uhi_private.ledger(actor,lot_id,request_id,kind,amount)
  values(p_actor,l.lot_id,p_request,'reserve',take_amount);
  remaining:=remaining-take_amount;
  exit when remaining=0;
 end loop;
 if remaining<>0 then raise exception 'INSUFFICIENT_CREDITS'; end if;
 return 'held_new';
end $$;

-- Caller MUST reconcile authoritative provider receipt (or proven zero cost).
-- Cancellation is not proof of zero cost. Over-cap holds require reconciliation.
create function public.uhi_settle_credits(p_actor uuid,p_request uuid,p_actual bigint,p_receipt text)
 returns text language plpgsql security definer set search_path='' as $$
declare r uhi_private.requests%rowtype; a uhi_private.allocations%rowtype;
 remaining bigint; charged bigint; released bigint;
begin
 if p_actor is null or p_request is null or p_actual is null or p_actual<0
 or p_receipt is null or p_receipt !~ '^[a-f0-9]{64}$' then raise exception 'INVALID_SETTLEMENT'; end if;
 perform 1 from uhi_private.wallets where actor=p_actor for update;
 if not found then raise exception 'WALLET_UNAVAILABLE'; end if;
 select * into r from uhi_private.requests where actor=p_actor and request_id=p_request;
 if not found then raise exception 'REQUEST_NOT_FOUND'; end if;
 if r.state='settled' then
  if r.actual<>p_actual or r.receipt_sha256<>p_receipt then raise exception 'SETTLEMENT_CONFLICT'; end if;
  return 'replay_settled';
 end if;
 if p_actual>r.reserved then raise exception 'OVER_CAP_RECONCILIATION_REQUIRED'; end if;
 remaining:=p_actual;
 for a in select * from uhi_private.allocations where actor=p_actor and request_id=p_request order by ordinal
 loop
  charged:=least(remaining,a.held); released:=a.held-charged; remaining:=remaining-charged;
  if charged>0 then
   insert into uhi_private.ledger(actor,lot_id,request_id,kind,amount)
   values(p_actor,a.lot_id,p_request,'charge',charged);
  end if;
  if released>0 then
   -- An expired lot remains expired; releasing does not renew it.
   update uhi_private.lots set available=available+released where actor=p_actor and lot_id=a.lot_id;
   insert into uhi_private.ledger(actor,lot_id,request_id,kind,amount)
   values(p_actor,a.lot_id,p_request,'release',released);
  end if;
 end loop;
 if remaining<>0 then raise exception 'ALLOCATION_INTEGRITY'; end if;
 update uhi_private.requests set state='settled',actual=p_actual,receipt_sha256=p_receipt
 where actor=p_actor and request_id=p_request;
 return 'settled_new';
end $$;

create function public.uhi_credit_balance(p_actor uuid) returns jsonb
language sql security definer set search_path='' as $$
 select jsonb_build_object('available',coalesce((select sum(available) from uhi_private.lots
 where actor=p_actor and (expires_at is null or expires_at>statement_timestamp())),0),
 'held',coalesce((select sum(reserved) from uhi_private.requests where actor=p_actor and state='held'),0))
 where exists(select 1 from uhi_private.wallets where actor=p_actor)
$$;
revoke all on function public.uhi_grant_credits(uuid,text,text,bigint,timestamptz),
 public.uhi_reserve_credits(uuid,uuid,text,bigint),public.uhi_settle_credits(uuid,uuid,bigint,text),
 public.uhi_credit_balance(uuid) from public,anon,authenticated;
grant execute on function public.uhi_grant_credits(uuid,text,text,bigint,timestamptz),
 public.uhi_reserve_credits(uuid,uuid,text,bigint),public.uhi_settle_credits(uuid,uuid,bigint,text),
 public.uhi_credit_balance(uuid) to service_role;
commit;
