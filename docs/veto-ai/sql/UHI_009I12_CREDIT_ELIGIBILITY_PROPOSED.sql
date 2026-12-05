-- PROPOSED ONLY after 009I8, fresh isolated consumer DB. No live migration.
-- Conservative interim policy: welcome/promotional may fund FREE or paid;
-- monthly only exact current approved paid term. Purchased and refunded
-- lots stay unavailable until independently verified issuance is implemented.
-- The existing paid proof lock is acquired by authorize/claim before using
-- this predicate; no paid lot may be spent on a FREE request.
begin;
create function uhi_private.credit_lot_eligible(p_actor uuid,p_lot uuid,
 p_order text,p_revision text,p_cutoff timestamptz) returns boolean
language sql stable set search_path='' as $eligibility$
 select coalesce((select l.revoked_at is null
  and (l.expires_at is null or l.expires_at>p_cutoff)
  and case
   when l.kind in ('welcome','promotional') then true
   when l.kind='monthly' then p_order is not null and p_revision is not null
    and exists(select 1 from uhi_private.ai_paid_terms t
      where t.actor=l.actor and t.lot_id=l.lot_id and t.order_id=p_order
      and t.policy_revision=p_revision and t.revoked_at is null
      and t.starts_at<=p_cutoff and t.ends_at>p_cutoff
      and l.source_key='paid:'||t.order_id and l.issued=t.credits
      and l.expires_at=t.ends_at
      and not exists(select 1 from uhi_private.paid_refund_tombstones f where f.order_id=t.order_id))
   else false end
 from uhi_private.lots l where l.actor=p_actor and l.lot_id=p_lot),false)
$eligibility$;

create function uhi_private.reserve_eligible_credits(p_actor uuid,p_request uuid,p_hash text,p_amount bigint,p_order text,p_revision text)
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
 and uhi_private.credit_lot_eligible(actor,lot_id,p_order,p_revision,cutoff)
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

create function uhi_private.reserve_eligible_external(p_actor uuid,p_request uuid,p_hash text,
 p_credits bigint,p_cap bigint,p_paid boolean,p_order text,p_revision text) returns text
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
  result:=uhi_private.reserve_eligible_credits(p_actor,p_request,p_hash,p_credits,p_order,p_revision);
  if result='held_new' then raise exception 'COST_HOLD_INTEGRITY'; end if;
  return 'replay_'||h.state;
 end if;
 allowed:=b.funded_cap-b.spent-b.held-case when p_paid then 0 else b.protected_reserve end;
 if not b.enabled or p_cap>allowed then raise exception 'GLOBAL_BUDGET_UNAVAILABLE'; end if;
 result:=uhi_private.reserve_eligible_credits(p_actor,p_request,p_hash,p_credits,p_order,p_revision);
 if result<>'held_new' then raise exception 'COST_HOLD_INTEGRITY'; end if;
 insert into uhi_private.cost_holds(actor,request_id,cap) values(p_actor,p_request,p_cap);
 update uhi_private.company_budget set held=held+p_cap where singleton;
 return 'held_new';
end $$;

create or replace function uhi_private.authorize_dispatch_bound(p_actor uuid,p_request uuid,p_auth text,p_body text,
 p_credits bigint,p_cap bigint,p_paid boolean,p_expires timestamptz,p_order text,p_revision text) returns text
language plpgsql security definer set search_path='' as $$
declare d uhi_private.dispatches%rowtype; result text; term jsonb;
begin
 if p_actor is null or p_request is null or p_auth is null or p_auth !~ '^[a-f0-9]{64}$'
 or p_body is null or p_body !~ '^[a-f0-9]{64}$' or p_expires is null or p_paid is null
 or (p_paid and (p_order is null or p_revision is null))
 or (not p_paid and (p_order is not null or p_revision is not null)) then
  raise exception 'INVALID_DISPATCH';
 end if;
 if p_cap is null or p_cap not between 1 and 1000000000000 or p_credits is null
 or p_credits not between 1 and 10000000 or p_credits < (p_cap+999)/1000
 then raise exception 'INVALID_CREDIT_CAP'; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 select * into d from uhi_private.dispatches where actor=p_actor and request_id=p_request;
 if found then
  if d.paid_reservation is distinct from p_paid or d.paid_order_id is distinct from p_order
   or d.paid_policy_revision is distinct from p_revision or d.authorization_sha256<>p_auth or d.body_sha256<>p_body or d.expires_at<>p_expires then
   raise exception 'AUTHORIZATION_CONFLICT'; end if;
  -- Check cap and credits against the original reservation, no new grant.
  result:=uhi_private.reserve_eligible_external(p_actor,p_request,p_auth,p_credits,p_cap,p_paid,p_order,p_revision);
  if result='held_new' then raise exception 'DISPATCH_INTEGRITY'; end if;
  return 'replay_'||d.state;
 end if;
 if p_expires<=clock_timestamp() or p_expires>clock_timestamp()+interval '5 minutes'
 then raise exception 'INVALID_DISPATCH_EXPIRY'; end if;
 if p_paid then
  term:=uhi_private.current_paid_term(p_actor);
  if term is null or term->>'order_id' is distinct from p_order
  or term->>'policy_revision' is distinct from p_revision
  or not uhi_private.lock_current_billing_proof(p_actor,p_order,term->>'plan',
   (term->>'starts_at')::timestamptz,(term->>'ends_at')::timestamptz)
  then raise exception 'PAID_TERM_UNAVAILABLE'; end if;
 else
  -- Coordinate FREE admission with the verified billing settlement actor lock.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_actor::text));
 end if;
 result:=uhi_private.reserve_eligible_external(p_actor,p_request,p_auth,p_credits,p_cap,p_paid,p_order,p_revision);
 if result<>'held_new' then raise exception 'DISPATCH_INTEGRITY'; end if;
 insert into uhi_private.dispatches(actor,request_id,authorization_sha256,body_sha256,expires_at,paid_reservation,paid_order_id,paid_policy_revision)
 values(p_actor,p_request,p_auth,p_body,p_expires,p_paid,p_order,p_revision);
 return 'ready_new';
end $$;

create or replace function uhi_private.claim_dispatch(p_actor uuid,p_request uuid,p_auth text,p_body text)
 returns boolean language plpgsql security definer set search_path='' as $$
declare b uhi_private.company_budget%rowtype; cutoff timestamptz; d0 uhi_private.dispatches%rowtype; term jsonb;
begin
 select * into b from uhi_private.company_budget where singleton for update;
 if not found or not b.enabled then return false; end if;
 select * into d0 from uhi_private.dispatches where actor=p_actor and request_id=p_request;
 if not found or d0.state<>'ready' or d0.authorization_sha256 is distinct from p_auth
 or d0.body_sha256 is distinct from p_body then return false; end if;
 if d0.paid_reservation then
  term:=uhi_private.current_paid_term(p_actor);
  if term is null or term->>'order_id' is distinct from d0.paid_order_id
  or term->>'policy_revision' is distinct from d0.paid_policy_revision
  or not uhi_private.lock_current_billing_proof(p_actor,d0.paid_order_id,term->>'plan',
   (term->>'starts_at')::timestamptz,(term->>'ends_at')::timestamptz)
  then return false; end if;
 else
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_actor::text));
 end if;
 cutoff:=clock_timestamp();
 update uhi_private.dispatches d set state='claimed',claimed_at=cutoff
 where d.actor=p_actor and d.request_id=p_request and d.state='ready'
 and d.authorization_sha256=p_auth and d.body_sha256=p_body and d.expires_at>cutoff
 and exists(select 1 from uhi_private.cost_holds h where h.actor=d.actor and h.request_id=d.request_id and h.state='held')
 and exists(select 1 from uhi_private.requests r where r.actor=d.actor and r.request_id=d.request_id and r.state='held')
 and not exists(select 1 from uhi_private.allocations a
  join uhi_private.lots l on l.actor=a.actor and l.lot_id=a.lot_id
  where a.actor=d.actor and a.request_id=d.request_id
  and not uhi_private.credit_lot_eligible(l.actor,l.lot_id,d.paid_order_id,d.paid_policy_revision,cutoff))
 and exists(select 1 from uhi_private.export_permissions c where c.actor=d.actor and c.request_id=d.request_id
  and c.authorization_sha256=d.authorization_sha256 and c.body_sha256=d.body_sha256
  and c.granted_at is not null and c.revoked_at is null and c.expires_at>cutoff);
 return found;
end $$;

-- Existing UI balance must not advertise a refunded, unverified pack or
-- another term's monthly credits as spendable. This is an informational
-- snapshot, not a reservation or authorization; DB checks above are decisive.
create or replace function public.uhi_credit_balance(p_actor uuid) returns jsonb
language sql security definer set search_path='' as $balance$
 with current_term as (
  select uhi_private.current_paid_term(p_actor) as term
 ), verified_term as (
  select t.term from current_term t
  join public.vc_billing_orders o on o.order_id=t.term->>'order_id'
  join public.vc_billing_memberships m on m.user_id=o.user_id
  where o.user_id=p_actor and o.status='finished' and o.provider='NOWPAYMENTS'
  and o.plan_code=t.term->>'plan' and o.billing_cycle='monthly'
  and o.price_currency='usd' and o.price_usd_cents=case o.plan_code when 'PLUS' then 1900 when 'PRO' then 4900 else -1 end
  and o.provider_payment_id ~ '^[1-9][0-9]{0,31}$'
  and o.pay_currency in ('usdttrc20','usdterc20','btc','eth')
  and case when o.pay_amount ~ '^(0|[1-9][0-9]{0,31})([.][0-9]{1,18})?$'
       then o.pay_amount::numeric>0 else false end
  and o.completed_at<=o.paid_period_from and o.completed_at<=statement_timestamp()
  and o.paid_period_from=(t.term->>'starts_at')::timestamptz
  and o.paid_period_until=(t.term->>'ends_at')::timestamptz
  and o.paid_period_from<=statement_timestamp() and o.paid_period_until>statement_timestamp()
  and o.paid_period_until-o.paid_period_from<=interval '32 days'
  and m.plan_code=o.plan_code and m.billing_cycle='monthly'
  and m.status in ('active','cancel_at_period_end')
  and m.active_from<=o.paid_period_from and m.active_until>=o.paid_period_until
  and not exists(select 1 from public.vc_billing_orders x where x.user_id=p_actor
    and x.order_id<>o.order_id and x.plan_code=o.plan_code and x.billing_cycle='monthly'
    and x.status='finished' and x.paid_period_from<=statement_timestamp()
    and x.paid_period_until>statement_timestamp())
  and exists(select 1 from public.vc_billing_events e where e.order_id=o.order_id
    and e.provider_payment_id=o.provider_payment_id and e.state='finished'
    and e.payload_sha256 ~ '^[a-f0-9]{64}$')
  and not exists(select 1 from public.vc_billing_events e where e.order_id=o.order_id
    and e.provider_payment_id=o.provider_payment_id and e.state='refunded')
 )
 select jsonb_build_object('available',coalesce((select sum(l.available)
  from uhi_private.lots l where l.actor=p_actor
  and uhi_private.credit_lot_eligible(l.actor,l.lot_id,
    (select term->>'order_id' from verified_term),
    (select term->>'policy_revision' from verified_term),statement_timestamp())),0),
 'held',coalesce((select sum(reserved) from uhi_private.requests where actor=p_actor and state='held'),0))
 where exists(select 1 from uhi_private.wallets where actor=p_actor)
$balance$;

revoke all on function uhi_private.credit_lot_eligible(uuid,uuid,text,text,timestamptz),
 uhi_private.reserve_eligible_credits(uuid,uuid,text,bigint,text,text),
 uhi_private.reserve_eligible_external(uuid,uuid,text,bigint,bigint,boolean,text,text)
 from public,anon,authenticated,service_role;
commit;
