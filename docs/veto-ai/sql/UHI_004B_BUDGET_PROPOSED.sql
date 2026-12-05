-- PROPOSED ONLY, after UHI_004A; run only on isolated consumer DB QA.
-- A single company envelope accounts for confirmed actual cost + outstanding holds.
-- All money is integer micro-USD including allocated funding fees.
begin;
create table uhi_private.company_budget (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 funded_cap bigint not null default 0 check(funded_cap between 0 and 1000000000000),
 held bigint not null default 0 check(held>=0),
 spent bigint not null default 0 check(spent>=0),
 protected_reserve bigint not null default 0 check(protected_reserve>=0),
 welcome_cap bigint not null default 0 check(welcome_cap>=0),
 welcome_committed bigint not null default 0 check(welcome_committed>=0),
 check(protected_reserve<=funded_cap),
 check(welcome_cap<=funded_cap),
 check(welcome_committed<=welcome_cap)
);
insert into uhi_private.company_budget(singleton) values(true);
create table uhi_private.cost_holds (
 actor uuid not null, request_id uuid not null,
 cap bigint not null check(cap between 1 and 1000000000000),
 actual bigint check(actual>=0),
 receipt text check(receipt ~ '^[a-f0-9]{64}$'),
 state text not null default 'held' check(state in ('held','settled','over_cap')),
 primary key(actor,request_id),
 foreign key(actor,request_id) references uhi_private.requests(actor,request_id),
 check((state='held' and actual is null and receipt is null) or
 (state in ('settled','over_cap') and actual is not null and receipt is not null))
);
alter table uhi_private.company_budget enable row level security;
alter table uhi_private.cost_holds enable row level security;
revoke all on uhi_private.company_budget,uhi_private.cost_holds from public,anon,authenticated,service_role;

-- Prevent bypass of company protection by direct service RPC invocation.
-- Existing functions remain internal owner-only primitives.
revoke execute on function public.uhi_reserve_credits(uuid,uuid,text,bigint),
 public.uhi_settle_credits(uuid,uuid,bigint,text),
 public.uhi_grant_credits(uuid,text,text,bigint,timestamptz) from service_role;

-- Only service-controlled approved risk decisions reach this function.
-- Grant stays disabled until owner funding and activation; no provider calls.
create function uhi_private.grant_welcome(p_actor uuid,p_amount bigint,p_budget bigint,
 p_expiry timestamptz) returns uuid
language plpgsql security definer set search_path='' as $$
declare b uhi_private.company_budget%rowtype; l uhi_private.lots%rowtype; result uuid;
begin
 if p_actor is null or p_amount is null or p_amount not between 1 and 10000000
 or p_budget is null or p_budget not between 1 and 1000000000000 or p_expiry is null
 then raise exception 'INVALID_WELCOME'; end if;
 select * into b from uhi_private.company_budget where singleton for update;
 select * into l from uhi_private.lots where actor=p_actor and kind='welcome';
 if found then
  if l.source_key<>'welcome:v1' or l.issued<>p_amount or l.expires_at is distinct from p_expiry
   then raise exception 'WELCOME_CONFLICT'; end if;
  return l.lot_id;
 end if;
 -- Verified email is necessary, not sufficient: backend anti-abuse approval also required.
 if not exists(select 1 from auth.users where id=p_actor and email_confirmed_at is not null
  and is_anonymous is false and email_confirmed_at<=clock_timestamp()
  and p_expiry>clock_timestamp()) then raise exception 'WELCOME_IDENTITY_REQUIRED'; end if;
 if not b.enabled or p_budget>b.welcome_cap-b.welcome_committed
  or p_budget>greatest(0,b.funded_cap-b.protected_reserve-b.spent-b.held)
  then raise exception 'WELCOME_BUDGET_UNAVAILABLE'; end if;
 result:=public.uhi_grant_credits(p_actor,'welcome:v1','welcome',p_amount,p_expiry);
 update uhi_private.company_budget set welcome_committed=welcome_committed+p_budget where singleton;
 return result;
end $$;

-- Both wallet and company holds commit or roll back together. Company lock
-- precedes actor lock for every composite mutation. No daily message count.
create function uhi_private.reserve_external(p_actor uuid,p_request uuid,p_hash text,
 p_credits bigint,p_cap bigint,p_paid boolean) returns text
language plpgsql security definer set search_path='' as $$
declare b uhi_private.company_budget%rowtype; h uhi_private.cost_holds%rowtype;
 result text; allowed bigint;
begin
 if p_actor is null or p_request is null or p_cap is null
 or p_cap not between 1 and 1000000000000 or p_paid is null
 then raise exception 'INVALID_COST_HOLD'; end if;
 select * into b from uhi_private.company_budget where singleton for update;
 select * into h from uhi_private.cost_holds where actor=p_actor and request_id=p_request;
 if found then
  if h.cap<>p_cap then raise exception 'COST_HOLD_CONFLICT'; end if;
  result:=public.uhi_reserve_credits(p_actor,p_request,p_hash,p_credits);
  if result='held_new' then raise exception 'COST_HOLD_INTEGRITY'; end if;
  return 'replay_'||h.state;
 end if;
 allowed:=b.funded_cap-b.spent-b.held-case when p_paid then 0 else b.protected_reserve end;
 if not b.enabled or p_cap>allowed then raise exception 'GLOBAL_BUDGET_UNAVAILABLE'; end if;
 result:=public.uhi_reserve_credits(p_actor,p_request,p_hash,p_credits);
 if result<>'held_new' then raise exception 'COST_HOLD_INTEGRITY'; end if;
 insert into uhi_private.cost_holds(actor,request_id,cap) values(p_actor,p_request,p_cap);
 update uhi_private.company_budget set held=held+p_cap where singleton;
 return 'held_new';
end $$;

-- A confirmed cost over cap is recorded, freezes company admissions and
-- retains the user credit hold for manual reconciliation. Never silently
-- release a hold when the vendor may have charged. No automatic retry.
create function uhi_private.settle_external(p_actor uuid,p_request uuid,p_credits bigint,
 p_actual bigint,p_receipt text) returns text
language plpgsql security definer set search_path='' as $$
declare h uhi_private.cost_holds%rowtype; r uhi_private.requests%rowtype; result text;
begin
 if p_actor is null or p_request is null or p_actual is null or p_actual not between 0 and 1000000000000
 or p_credits is null or p_credits<0 or p_receipt is null or p_receipt !~ '^[a-f0-9]{64}$'
 then raise exception 'INVALID_COST_SETTLEMENT'; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 select * into h from uhi_private.cost_holds where actor=p_actor and request_id=p_request;
 if not found then raise exception 'COST_HOLD_NOT_FOUND'; end if;
 select * into r from uhi_private.requests where actor=p_actor and request_id=p_request;
 if h.state='over_cap' then
  if h.actual<>p_actual or h.receipt<>p_receipt then raise exception 'COST_RECEIPT_CONFLICT'; end if;
  return 'reconciliation_required';
 end if;
 if h.state='settled' then
  if h.actual<>p_actual or h.receipt<>p_receipt then raise exception 'COST_RECEIPT_CONFLICT'; end if;
  return public.uhi_settle_credits(p_actor,p_request,p_credits,p_receipt);
 end if;
 if p_actual>h.cap or p_credits>r.reserved then
  update uhi_private.cost_holds set state='over_cap',actual=p_actual,receipt=p_receipt
   where actor=p_actor and request_id=p_request;
  update uhi_private.company_budget set enabled=false,held=held-h.cap,spent=spent+p_actual where singleton;
  return 'reconciliation_required';
 end if;
 result:=public.uhi_settle_credits(p_actor,p_request,p_credits,p_receipt);
 if result<>'settled_new' then raise exception 'COST_SETTLEMENT_INTEGRITY'; end if;
 update uhi_private.cost_holds set state='settled',actual=p_actual,receipt=p_receipt
 where actor=p_actor and request_id=p_request;
 update uhi_private.company_budget set held=held-h.cap,spent=spent+p_actual where singleton;
 return result;
end $$;

revoke all on function uhi_private.grant_welcome(uuid,bigint,bigint,timestamptz),
 uhi_private.reserve_external(uuid,uuid,text,bigint,bigint,boolean),
 uhi_private.settle_external(uuid,uuid,bigint,bigint,text) from public,anon,authenticated;
grant execute on function uhi_private.grant_welcome(uuid,bigint,bigint,timestamptz),
 uhi_private.reserve_external(uuid,uuid,text,bigint,bigint,boolean),
 uhi_private.settle_external(uuid,uuid,bigint,bigint,text) to service_role;
-- No public wrappers or runtime DB connection introduced. Owner-only funding
-- reconciliation and explicit kill-switch management required before activation.
commit;
