-- PROPOSED ONLY after 004A/B, 005B, 009I3 and 009I4. No live migration.
-- Owner-only approval table: populate only from an approved AI offer and a
-- verified individual payment period. No generic service-role approval insert.
begin;
alter table uhi_private.lots add column revoked_at timestamptz;
create table uhi_private.ai_paid_terms (
 order_id text primary key check(char_length(order_id) between 1 and 160),
 actor uuid not null,
 plan text not null check(plan in ('PLUS','PRO')),
 starts_at timestamptz not null,
 ends_at timestamptz not null,
 credits bigint not null check(credits between 1 and 10000000),
 policy_revision text not null check(policy_revision ~ '^[a-f0-9]{64}$'),
 approved_at timestamptz not null default clock_timestamp(),
 revoked_at timestamptz,
 lot_id uuid,
 foreign key(actor,lot_id) references uhi_private.lots(actor,lot_id),
 check(isfinite(starts_at) and isfinite(ends_at) and ends_at>starts_at
  and ends_at-starts_at<=interval '32 days')
);
create index uhi_paid_term_actor_idx on uhi_private.ai_paid_terms(actor,starts_at,ends_at);
alter table uhi_private.ai_paid_terms enable row level security;
revoke all on uhi_private.ai_paid_terms from public,anon,authenticated,service_role;
-- Durable refund before the AI approval even exists; never re-activate the
-- same order from a late or replayed payment event.
create table uhi_private.paid_refund_tombstones (
 order_id text primary key check(char_length(order_id) between 1 and 160),
 actor uuid not null,
 recorded_at timestamptz not null default clock_timestamp()
);
alter table uhi_private.paid_refund_tombstones enable row level security;
revoke all on uhi_private.paid_refund_tombstones from public,anon,authenticated,service_role;
create table uhi_private.commercial_lifecycle_config (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false
);
insert into uhi_private.commercial_lifecycle_config(singleton) values(true);
alter table uhi_private.commercial_lifecycle_config enable row level security;
revoke all on uhi_private.commercial_lifecycle_config from public,anon,authenticated,service_role;

-- Current order proof is a second prerequisite, separate from owner approval.
-- No future renewal credits or overlapping paid AI terms. Policy amount is
-- owner-approved in the immutable term, not a browser or service RPC argument.
-- Billing source rows must be checked under transaction locks before live use.
-- This helper consumes only a trusted, freshly verified receipt projection;
-- atomic source integration and refund callback ordering remain release gates.
create function uhi_private.activate_paid_term(p_actor uuid,p_order text,p_plan text,
 p_start timestamptz,p_end timestamptz,p_revision text)
 returns text language plpgsql security definer set search_path='' as $$
declare t uhi_private.ai_paid_terms%rowtype; lot uuid; cutoff timestamptz;
begin
 perform 1 from uhi_private.company_budget where singleton for update;
 if not found then raise exception 'BUDGET_UNAVAILABLE'; end if;
 if not exists(select 1 from uhi_private.commercial_lifecycle_config where singleton and enabled)
 then return 'disabled'; end if;
 cutoff:=clock_timestamp();
 select * into t from uhi_private.ai_paid_terms where order_id=p_order for update;
 if not found or t.actor is distinct from p_actor or t.plan is distinct from p_plan
 or t.starts_at is distinct from p_start or t.ends_at is distinct from p_end
 or t.policy_revision is distinct from p_revision then return 'denied'; end if;
 if exists(select 1 from uhi_private.paid_refund_tombstones where order_id=p_order)
 then return 'denied'; end if;
 if t.revoked_at is not null or not (t.starts_at<=cutoff and cutoff<t.ends_at)
 then return 'denied'; end if;
 if not exists(select 1 from auth.users where id=p_actor and is_anonymous is false
  and email_confirmed_at is not null and email_confirmed_at<=cutoff) then return 'denied'; end if;
 if exists(select 1 from uhi_private.ai_paid_terms x where x.actor=p_actor
  and x.order_id<>p_order and x.lot_id is not null and x.revoked_at is null
  and x.starts_at<t.ends_at and x.ends_at>t.starts_at) then return 'overlap'; end if;
 if t.lot_id is not null then
  if not exists(select 1 from uhi_private.lots l where l.actor=p_actor and l.lot_id=t.lot_id
   and l.source_key='paid:'||p_order and l.kind='monthly' and l.issued=t.credits
   and l.expires_at=t.ends_at and l.revoked_at is null) then raise exception 'TERM_LOT_INTEGRITY'; end if;
  return 'replay_active';
 end if;
 lot:=public.uhi_grant_credits(p_actor,'paid:'||p_order,'monthly',t.credits,t.ends_at);
 if exists(select 1 from uhi_private.lots l where l.actor=p_actor and l.lot_id=lot and l.revoked_at is not null)
 then raise exception 'REVOKED_LOT'; end if;
 update uhi_private.ai_paid_terms set lot_id=lot where order_id=p_order;
 return 'activated_new';
end $$;

-- Trusted verified refund handler only; no payment refund initiated here.
-- Revocation is irreversible for the order. Do not zero lots: held and
-- released amounts remain auditable, but revoked credits never spend again.
create function uhi_private.revoke_paid_term(p_actor uuid,p_order text)
 returns text language plpgsql security definer set search_path='' as $$
declare t uhi_private.ai_paid_terms%rowtype; refund_actor uuid; cutoff timestamptz;
begin
 if p_actor is null or p_order is null or char_length(p_order) not between 1 and 160 then return 'denied'; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 if not found then raise exception 'BUDGET_UNAVAILABLE'; end if;
 select * into t from uhi_private.ai_paid_terms where order_id=p_order for update;
 if found and t.actor is distinct from p_actor then return 'denied'; end if;
 select actor into refund_actor from uhi_private.paid_refund_tombstones where order_id=p_order;
 if found then
  if refund_actor is distinct from p_actor then return 'denied'; end if;
  return 'replay_revoked';
 end if;
 cutoff:=clock_timestamp();
 insert into uhi_private.paid_refund_tombstones(order_id,actor,recorded_at) values(p_order,p_actor,cutoff);
 update uhi_private.ai_paid_terms set revoked_at=coalesce(revoked_at,cutoff) where order_id=p_order;
 update uhi_private.lots set revoked_at=coalesce(revoked_at,cutoff) where actor=p_actor and lot_id=t.lot_id;
 return 'revoked_new';
end $$;

-- Existing reserve/balance ignore revoked credits. Settlement still records
-- actual cost and releases unused allocation into the same revoked lot.
create or replace function public.uhi_reserve_credits(p_actor uuid,p_request uuid,p_hash text,p_amount bigint)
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
 for l in select * from uhi_private.lots where actor=p_actor and available>0 and revoked_at is null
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

create or replace function public.uhi_credit_balance(p_actor uuid) returns jsonb
language sql security definer set search_path='' as $$
 select jsonb_build_object('available',coalesce((select sum(available) from uhi_private.lots
 where actor=p_actor and revoked_at is null and (expires_at is null or expires_at>statement_timestamp())),0),
 'held',coalesce((select sum(reserved) from uhi_private.requests where actor=p_actor and state='held'),0))
 where exists(select 1 from uhi_private.wallets where actor=p_actor)
$$;

-- Claim blocks revoked or expired allocated lots before dispatch. Already
-- claimed work is settled normally; no automatic retry or free cost assumption.
create or replace function uhi_private.claim_dispatch(p_actor uuid,p_request uuid,p_auth text,p_body text)
 returns boolean language plpgsql security definer set search_path='' as $$
declare b uhi_private.company_budget%rowtype; cutoff timestamptz;
begin
 select * into b from uhi_private.company_budget where singleton for update;
 if not found or not b.enabled then return false; end if;
 cutoff:=clock_timestamp();
 update uhi_private.dispatches d set state='claimed',claimed_at=cutoff
 where d.actor=p_actor and d.request_id=p_request and d.state='ready'
 and d.authorization_sha256=p_auth and d.body_sha256=p_body and d.expires_at>cutoff
 and exists(select 1 from uhi_private.cost_holds h where h.actor=d.actor and h.request_id=d.request_id and h.state='held')
 and exists(select 1 from uhi_private.requests r where r.actor=d.actor and r.request_id=d.request_id and r.state='held')
 and not exists(select 1 from uhi_private.allocations a
  join uhi_private.lots l on l.actor=a.actor and l.lot_id=a.lot_id
  where a.actor=d.actor and a.request_id=d.request_id
  and (l.revoked_at is not null or (l.expires_at is not null and l.expires_at<=cutoff)))
 and exists(select 1 from uhi_private.export_permissions c where c.actor=d.actor and c.request_id=d.request_id
  and c.authorization_sha256=d.authorization_sha256 and c.body_sha256=d.body_sha256
  and c.granted_at is not null and c.revoked_at is null and c.expires_at>cutoff);
 return found;
end $$;

-- Read projection, not an entitlement until paired with fresh verified payment
-- proof and session by the authenticated runtime.
create function uhi_private.current_paid_term(p_actor uuid) returns jsonb
language sql stable security definer set search_path='' as $paid_term$
 select pg_catalog.jsonb_build_object('actor',t.actor,'plan',t.plan,'order_id',t.order_id,
  'starts_at',t.starts_at,'ends_at',t.ends_at,'policy_revision',t.policy_revision)
 from uhi_private.ai_paid_terms t
 join uhi_private.lots l on l.actor=t.actor and l.lot_id=t.lot_id
 where t.actor=p_actor and t.revoked_at is null and l.revoked_at is null
 and not exists(select 1 from uhi_private.paid_refund_tombstones f where f.order_id=t.order_id)
 and t.starts_at<=statement_timestamp() and t.ends_at>statement_timestamp()
 and l.source_key='paid:'||t.order_id and l.kind='monthly' and l.issued=t.credits
 and l.expires_at=t.ends_at
 and exists(select 1 from uhi_private.commercial_lifecycle_config where singleton and enabled)
 and exists(select 1 from auth.users where id=p_actor and is_anonymous is false
  and email_confirmed_at is not null and email_confirmed_at<=statement_timestamp())
$paid_term$;
revoke all on function uhi_private.current_paid_term(uuid) from public,anon,authenticated,service_role;
grant execute on function uhi_private.current_paid_term(uuid) to service_role;
revoke all on function public.uhi_grant_credits(uuid,text,text,bigint,timestamptz),
 public.uhi_reserve_credits(uuid,uuid,text,bigint),public.uhi_settle_credits(uuid,uuid,bigint,text)
 from public,anon,authenticated,service_role;

revoke all on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) from public,anon,authenticated,service_role;
grant execute on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) to service_role;
commit;
