-- PROPOSED ONLY; requires actual billing schema compatibility and staged QA.
-- Current known billing columns are from the existing server reader, not an
-- inspected live schema. No webhook changes, no production migration.
-- Lock contract: company -> order -> membership. Never invoke from inside
-- billing settlement transaction that already holds billing locks. Reconcile
-- in a separate transaction after verified billing commit.
begin;
create function uhi_private.lock_current_billing_proof(p_actor uuid,p_order text,p_plan text,
 p_start timestamptz,p_end timestamptz) returns boolean
language plpgsql security definer set search_path='' as $$
declare cutoff timestamptz; o record; m record;
begin
 if p_actor is null or p_order is null or p_plan is null or p_plan not in ('PLUS','PRO')
 or p_start is null or p_end is null then return false; end if;
 select * into o from public.vc_billing_orders where order_id=p_order and user_id=p_actor for update;
 if not found then return false; end if;
 select * into m from public.vc_billing_memberships where user_id=p_actor for update;
 if not found then return false; end if;
 cutoff:=clock_timestamp();
 if o.status is distinct from 'finished' or o.plan_code is distinct from p_plan
 or o.billing_cycle is distinct from 'monthly' or o.price_currency is distinct from 'usd'
 or o.price_usd_cents is distinct from (case p_plan when 'PLUS' then 1900 else 4900 end)
 or o.provider_payment_id is null or o.provider_payment_id::text !~ '^[1-9][0-9]{0,31} or o.completed_at>cutoff
 or o.completed_at>p_start or o.paid_period_from is distinct from p_start
 or o.paid_period_until is distinct from p_end or not (p_start<=cutoff and cutoff<p_end)
 or p_end-p_start>interval '32 days'
 or m.plan_code is distinct from p_plan or m.billing_cycle is distinct from 'monthly'
 or m.status is null or m.status not in ('active','cancel_at_period_end')
 or m.active_from is null or m.active_until is null or m.active_from>p_start or m.active_until<p_end
 then return false; end if;
 if o.pay_amount::text::numeric<=0 then return false; end if;
 if p_order !~ ('^vc_'||lower(p_plan)||'_monthly_[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12} e where e.order_id=o.order_id
  and e.provider_payment_id=o.provider_payment_id and e.state='finished')
 or exists(select 1 from public.vc_billing_events e where e.order_id=o.order_id
  and e.provider_payment_id=o.provider_payment_id and e.state='refunded')
 then return false; end if;
 -- A newer membership pointer may be a prepaid future renewal. Only one
 -- current finished individual interval is eligible; ambiguity denies access.
 if exists(select 1 from public.vc_billing_orders x where x.user_id=p_actor and x.order_id<>p_order
  and x.plan_code=p_plan and x.billing_cycle='monthly' and x.status='finished'
  and x.paid_period_from<=cutoff and x.paid_period_until>cutoff) then return false; end if;
 return true;
end $$;
revoke all on function uhi_private.lock_current_billing_proof(uuid,text,text,timestamptz,timestamptz)
 from public,anon,authenticated,service_role;

create or replace function uhi_private.activate_paid_term(p_actor uuid,p_order text,p_plan text,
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
 if not uhi_private.lock_current_billing_proof(p_actor,p_order,p_plan,p_start,p_end)
 then return 'denied'; end if;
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

create or replace function uhi_private.revoke_paid_term(p_actor uuid,p_order text)
 returns text language plpgsql security definer set search_path='' as $$
declare t uhi_private.ai_paid_terms%rowtype; refund_actor uuid; cutoff timestamptz;
begin
 if p_actor is null or p_order is null or char_length(p_order) not between 1 and 160 then return 'denied'; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 if not found then raise exception 'BUDGET_UNAVAILABLE'; end if;
 -- Confirm the persisted provider-verified refund, not the caller's flag.
 perform 1 from public.vc_billing_orders o where o.order_id=p_order and o.user_id=p_actor
  and o.status='refunded' and o.provider_payment_id is not null
  and exists(select 1 from public.vc_billing_events e where e.order_id=o.order_id
   and e.provider_payment_id=o.provider_payment_id and e.state='refunded')
 for update of o;
 if not found then return 'denied'; end if;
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

-- Fresh isolated schema only: paid reservations bind to the current verified
-- order at reservation, and claim rechecks that same order, not a successor.
-- Approval fingerprint itself still needs explicit term binding in Python.
alter table uhi_private.dispatches add column paid_reservation boolean not null default false,
 add column paid_order_id text references uhi_private.ai_paid_terms(order_id),
 add check(paid_reservation=(paid_order_id is not null));

create or replace function uhi_private.authorize_dispatch(p_actor uuid,p_request uuid,p_auth text,p_body text,
 p_credits bigint,p_cap bigint,p_paid boolean,p_expires timestamptz) returns text
language plpgsql security definer set search_path='' as $
declare d uhi_private.dispatches%rowtype; result text; term jsonb; paid_order text;
begin
 if p_actor is null or p_request is null or p_auth is null or p_auth !~ '^[a-f0-9]{64}; never expose source proof helper.
revoke all on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) from public,anon,authenticated,service_role;
grant execute on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) to service_role;
commit;

 or p_body is null or p_body !~ '^[a-f0-9]{64}; never expose source proof helper.
revoke all on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) from public,anon,authenticated,service_role;
grant execute on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) to service_role;
commit;
 or p_expires is null then
  raise exception 'INVALID_DISPATCH';
 end if;
 if p_cap is null or p_cap not between 1 and 1000000000000 or p_credits is null
 or p_credits not between 1 and 10000000 or p_credits < (p_cap+999)/1000
 then raise exception 'INVALID_CREDIT_CAP'; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 select * into d from uhi_private.dispatches where actor=p_actor and request_id=p_request;
 if found then
  if d.paid_reservation is distinct from p_paid or d.authorization_sha256<>p_auth or d.body_sha256<>p_body or d.expires_at<>p_expires then
   raise exception 'AUTHORIZATION_CONFLICT'; end if;
  -- Check cap and credits against the original reservation, no new grant.
  result:=uhi_private.reserve_external(p_actor,p_request,p_auth,p_credits,p_cap,p_paid);
  if result='held_new' then raise exception 'DISPATCH_INTEGRITY'; end if;
  return 'replay_'||d.state;
 end if;
 if p_expires<=clock_timestamp() or p_expires>clock_timestamp()+interval '5 minutes'
 then raise exception 'INVALID_DISPATCH_EXPIRY'; end if;
 if p_paid is true then
  term:=uhi_private.current_paid_term(p_actor);
  paid_order:=term->>'order_id';
  if paid_order is null or not uhi_private.lock_current_billing_proof(p_actor,paid_order,term->>'plan',
   (term->>'starts_at')::timestamptz,(term->>'ends_at')::timestamptz)
  then raise exception 'PAID_TERM_UNAVAILABLE'; end if;
 end if;
 result:=uhi_private.reserve_external(p_actor,p_request,p_auth,p_credits,p_cap,p_paid);
 if result<>'held_new' then raise exception 'DISPATCH_INTEGRITY'; end if;
 insert into uhi_private.dispatches(actor,request_id,authorization_sha256,body_sha256,expires_at,paid_reservation,paid_order_id)
 values(p_actor,p_request,p_auth,p_body,p_expires,p_paid,paid_order);
 return 'ready_new';
end $;

create or replace function uhi_private.claim_dispatch(p_actor uuid,p_request uuid,p_auth text,p_body text)
 returns boolean language plpgsql security definer set search_path='' as $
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
  or not uhi_private.lock_current_billing_proof(p_actor,d0.paid_order_id,term->>'plan',
   (term->>'starts_at')::timestamptz,(term->>'ends_at')::timestamptz)
  then return false; end if;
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
  and (l.revoked_at is not null or (l.expires_at is not null and l.expires_at<=cutoff)))
 and exists(select 1 from uhi_private.export_permissions c where c.actor=d.actor and c.request_id=d.request_id
  and c.authorization_sha256=d.authorization_sha256 and c.body_sha256=d.body_sha256
  and c.granted_at is not null and c.revoked_at is null and c.expires_at>cutoff);
 return found;
end $;

-- Preserve prior service-only RPC boundary; never expose source proof helper.
revoke all on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) from public,anon,authenticated,service_role;
grant execute on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) to service_role;
commit;

 or o.pay_currency is null or o.pay_currency not in ('usdttrc20','usdterc20','btc','eth')
 or o.pay_amount is null or o.pay_amount::text !~ '^(0|[1-9][0-9]{0,31})([.][0-9]{1,18})? or o.completed_at>cutoff
 or o.completed_at>p_start or o.paid_period_from is distinct from p_start
 or o.paid_period_until is distinct from p_end or not (p_start<=cutoff and cutoff<p_end)
 or p_end-p_start>interval '32 days'
 or m.plan_code is distinct from p_plan or m.billing_cycle is distinct from 'monthly'
 or m.status is null or m.status not in ('active','cancel_at_period_end')
 or m.active_from is null or m.active_until is null or m.active_from>p_start or m.active_until<p_end
 then return false; end if;
 if not exists(select 1 from public.vc_billing_events e where e.order_id=o.order_id
  and e.provider_payment_id=o.provider_payment_id and e.state='finished')
 or exists(select 1 from public.vc_billing_events e where e.order_id=o.order_id
  and e.provider_payment_id=o.provider_payment_id and e.state='refunded')
 then return false; end if;
 -- A newer membership pointer may be a prepaid future renewal. Only one
 -- current finished individual interval is eligible; ambiguity denies access.
 if exists(select 1 from public.vc_billing_orders x where x.user_id=p_actor and x.order_id<>p_order
  and x.plan_code=p_plan and x.billing_cycle='monthly' and x.status='finished'
  and x.paid_period_from<=cutoff and x.paid_period_until>cutoff) then return false; end if;
 return true;
end $$;
revoke all on function uhi_private.lock_current_billing_proof(uuid,text,text,timestamptz,timestamptz)
 from public,anon,authenticated,service_role;

create or replace function uhi_private.activate_paid_term(p_actor uuid,p_order text,p_plan text,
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
 if not uhi_private.lock_current_billing_proof(p_actor,p_order,p_plan,p_start,p_end)
 then return 'denied'; end if;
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

create or replace function uhi_private.revoke_paid_term(p_actor uuid,p_order text)
 returns text language plpgsql security definer set search_path='' as $$
declare t uhi_private.ai_paid_terms%rowtype; refund_actor uuid; cutoff timestamptz;
begin
 if p_actor is null or p_order is null or char_length(p_order) not between 1 and 160 then return 'denied'; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 if not found then raise exception 'BUDGET_UNAVAILABLE'; end if;
 -- Confirm the persisted provider-verified refund, not the caller's flag.
 perform 1 from public.vc_billing_orders o where o.order_id=p_order and o.user_id=p_actor
  and o.status='refunded' and o.provider_payment_id is not null
  and exists(select 1 from public.vc_billing_events e where e.order_id=o.order_id
   and e.provider_payment_id=o.provider_payment_id and e.state='refunded')
 for update of o;
 if not found then return 'denied'; end if;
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

-- Fresh isolated schema only: paid reservations bind to the current verified
-- order at reservation, and claim rechecks that same order, not a successor.
-- Approval fingerprint itself still needs explicit term binding in Python.
alter table uhi_private.dispatches add column paid_reservation boolean not null default false,
 add column paid_order_id text references uhi_private.ai_paid_terms(order_id),
 add check(paid_reservation=(paid_order_id is not null));

create or replace function uhi_private.authorize_dispatch(p_actor uuid,p_request uuid,p_auth text,p_body text,
 p_credits bigint,p_cap bigint,p_paid boolean,p_expires timestamptz) returns text
language plpgsql security definer set search_path='' as $
declare d uhi_private.dispatches%rowtype; result text; term jsonb; paid_order text;
begin
 if p_actor is null or p_request is null or p_auth is null or p_auth !~ '^[a-f0-9]{64}; never expose source proof helper.
revoke all on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) from public,anon,authenticated,service_role;
grant execute on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) to service_role;
commit;

 or p_body is null or p_body !~ '^[a-f0-9]{64}; never expose source proof helper.
revoke all on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) from public,anon,authenticated,service_role;
grant execute on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) to service_role;
commit;
 or p_expires is null then
  raise exception 'INVALID_DISPATCH';
 end if;
 if p_cap is null or p_cap not between 1 and 1000000000000 or p_credits is null
 or p_credits not between 1 and 10000000 or p_credits < (p_cap+999)/1000
 then raise exception 'INVALID_CREDIT_CAP'; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 select * into d from uhi_private.dispatches where actor=p_actor and request_id=p_request;
 if found then
  if d.paid_reservation is distinct from p_paid or d.authorization_sha256<>p_auth or d.body_sha256<>p_body or d.expires_at<>p_expires then
   raise exception 'AUTHORIZATION_CONFLICT'; end if;
  -- Check cap and credits against the original reservation, no new grant.
  result:=uhi_private.reserve_external(p_actor,p_request,p_auth,p_credits,p_cap,p_paid);
  if result='held_new' then raise exception 'DISPATCH_INTEGRITY'; end if;
  return 'replay_'||d.state;
 end if;
 if p_expires<=clock_timestamp() or p_expires>clock_timestamp()+interval '5 minutes'
 then raise exception 'INVALID_DISPATCH_EXPIRY'; end if;
 if p_paid is true then
  term:=uhi_private.current_paid_term(p_actor);
  paid_order:=term->>'order_id';
  if paid_order is null or not uhi_private.lock_current_billing_proof(p_actor,paid_order,term->>'plan',
   (term->>'starts_at')::timestamptz,(term->>'ends_at')::timestamptz)
  then raise exception 'PAID_TERM_UNAVAILABLE'; end if;
 end if;
 result:=uhi_private.reserve_external(p_actor,p_request,p_auth,p_credits,p_cap,p_paid);
 if result<>'held_new' then raise exception 'DISPATCH_INTEGRITY'; end if;
 insert into uhi_private.dispatches(actor,request_id,authorization_sha256,body_sha256,expires_at,paid_reservation,paid_order_id)
 values(p_actor,p_request,p_auth,p_body,p_expires,p_paid,paid_order);
 return 'ready_new';
end $;

create or replace function uhi_private.claim_dispatch(p_actor uuid,p_request uuid,p_auth text,p_body text)
 returns boolean language plpgsql security definer set search_path='' as $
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
  or not uhi_private.lock_current_billing_proof(p_actor,d0.paid_order_id,term->>'plan',
   (term->>'starts_at')::timestamptz,(term->>'ends_at')::timestamptz)
  then return false; end if;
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
  and (l.revoked_at is not null or (l.expires_at is not null and l.expires_at<=cutoff)))
 and exists(select 1 from uhi_private.export_permissions c where c.actor=d.actor and c.request_id=d.request_id
  and c.authorization_sha256=d.authorization_sha256 and c.body_sha256=d.body_sha256
  and c.granted_at is not null and c.revoked_at is null and c.expires_at>cutoff);
 return found;
end $;

-- Preserve prior service-only RPC boundary; never expose source proof helper.
revoke all on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) from public,anon,authenticated,service_role;
grant execute on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) to service_role;
commit;

 or o.completed_at is null or o.completed_at>cutoff
 or o.completed_at>p_start or o.paid_period_from is distinct from p_start
 or o.paid_period_until is distinct from p_end or not (p_start<=cutoff and cutoff<p_end)
 or p_end-p_start>interval '32 days'
 or m.plan_code is distinct from p_plan or m.billing_cycle is distinct from 'monthly'
 or m.status is null or m.status not in ('active','cancel_at_period_end')
 or m.active_from is null or m.active_until is null or m.active_from>p_start or m.active_until<p_end
 then return false; end if;
 if not exists(select 1 from public.vc_billing_events e where e.order_id=o.order_id
  and e.provider_payment_id=o.provider_payment_id and e.state='finished')
 or exists(select 1 from public.vc_billing_events e where e.order_id=o.order_id
  and e.provider_payment_id=o.provider_payment_id and e.state='refunded')
 then return false; end if;
 -- A newer membership pointer may be a prepaid future renewal. Only one
 -- current finished individual interval is eligible; ambiguity denies access.
 if exists(select 1 from public.vc_billing_orders x where x.user_id=p_actor and x.order_id<>p_order
  and x.plan_code=p_plan and x.billing_cycle='monthly' and x.status='finished'
  and x.paid_period_from<=cutoff and x.paid_period_until>cutoff) then return false; end if;
 return true;
end $$;
revoke all on function uhi_private.lock_current_billing_proof(uuid,text,text,timestamptz,timestamptz)
 from public,anon,authenticated,service_role;

create or replace function uhi_private.activate_paid_term(p_actor uuid,p_order text,p_plan text,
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
 if not uhi_private.lock_current_billing_proof(p_actor,p_order,p_plan,p_start,p_end)
 then return 'denied'; end if;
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

create or replace function uhi_private.revoke_paid_term(p_actor uuid,p_order text)
 returns text language plpgsql security definer set search_path='' as $$
declare t uhi_private.ai_paid_terms%rowtype; refund_actor uuid; cutoff timestamptz;
begin
 if p_actor is null or p_order is null or char_length(p_order) not between 1 and 160 then return 'denied'; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 if not found then raise exception 'BUDGET_UNAVAILABLE'; end if;
 -- Confirm the persisted provider-verified refund, not the caller's flag.
 perform 1 from public.vc_billing_orders o where o.order_id=p_order and o.user_id=p_actor
  and o.status='refunded' and o.provider_payment_id is not null
  and exists(select 1 from public.vc_billing_events e where e.order_id=o.order_id
   and e.provider_payment_id=o.provider_payment_id and e.state='refunded')
 for update of o;
 if not found then return 'denied'; end if;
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

-- Fresh isolated schema only: paid reservations bind to the current verified
-- order at reservation, and claim rechecks that same order, not a successor.
-- Approval fingerprint itself still needs explicit term binding in Python.
alter table uhi_private.dispatches add column paid_reservation boolean not null default false,
 add column paid_order_id text references uhi_private.ai_paid_terms(order_id),
 add check(paid_reservation=(paid_order_id is not null));

create or replace function uhi_private.authorize_dispatch(p_actor uuid,p_request uuid,p_auth text,p_body text,
 p_credits bigint,p_cap bigint,p_paid boolean,p_expires timestamptz) returns text
language plpgsql security definer set search_path='' as $
declare d uhi_private.dispatches%rowtype; result text; term jsonb; paid_order text;
begin
 if p_actor is null or p_request is null or p_auth is null or p_auth !~ '^[a-f0-9]{64}; never expose source proof helper.
revoke all on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) from public,anon,authenticated,service_role;
grant execute on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) to service_role;
commit;

 or p_body is null or p_body !~ '^[a-f0-9]{64}; never expose source proof helper.
revoke all on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) from public,anon,authenticated,service_role;
grant execute on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) to service_role;
commit;
 or p_expires is null then
  raise exception 'INVALID_DISPATCH';
 end if;
 if p_cap is null or p_cap not between 1 and 1000000000000 or p_credits is null
 or p_credits not between 1 and 10000000 or p_credits < (p_cap+999)/1000
 then raise exception 'INVALID_CREDIT_CAP'; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 select * into d from uhi_private.dispatches where actor=p_actor and request_id=p_request;
 if found then
  if d.paid_reservation is distinct from p_paid or d.authorization_sha256<>p_auth or d.body_sha256<>p_body or d.expires_at<>p_expires then
   raise exception 'AUTHORIZATION_CONFLICT'; end if;
  -- Check cap and credits against the original reservation, no new grant.
  result:=uhi_private.reserve_external(p_actor,p_request,p_auth,p_credits,p_cap,p_paid);
  if result='held_new' then raise exception 'DISPATCH_INTEGRITY'; end if;
  return 'replay_'||d.state;
 end if;
 if p_expires<=clock_timestamp() or p_expires>clock_timestamp()+interval '5 minutes'
 then raise exception 'INVALID_DISPATCH_EXPIRY'; end if;
 if p_paid is true then
  term:=uhi_private.current_paid_term(p_actor);
  paid_order:=term->>'order_id';
  if paid_order is null or not uhi_private.lock_current_billing_proof(p_actor,paid_order,term->>'plan',
   (term->>'starts_at')::timestamptz,(term->>'ends_at')::timestamptz)
  then raise exception 'PAID_TERM_UNAVAILABLE'; end if;
 end if;
 result:=uhi_private.reserve_external(p_actor,p_request,p_auth,p_credits,p_cap,p_paid);
 if result<>'held_new' then raise exception 'DISPATCH_INTEGRITY'; end if;
 insert into uhi_private.dispatches(actor,request_id,authorization_sha256,body_sha256,expires_at,paid_reservation,paid_order_id)
 values(p_actor,p_request,p_auth,p_body,p_expires,p_paid,paid_order);
 return 'ready_new';
end $;

create or replace function uhi_private.claim_dispatch(p_actor uuid,p_request uuid,p_auth text,p_body text)
 returns boolean language plpgsql security definer set search_path='' as $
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
  or not uhi_private.lock_current_billing_proof(p_actor,d0.paid_order_id,term->>'plan',
   (term->>'starts_at')::timestamptz,(term->>'ends_at')::timestamptz)
  then return false; end if;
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
  and (l.revoked_at is not null or (l.expires_at is not null and l.expires_at<=cutoff)))
 and exists(select 1 from uhi_private.export_permissions c where c.actor=d.actor and c.request_id=d.request_id
  and c.authorization_sha256=d.authorization_sha256 and c.body_sha256=d.body_sha256
  and c.granted_at is not null and c.revoked_at is null and c.expires_at>cutoff);
 return found;
end $;

-- Preserve prior service-only RPC boundary; never expose source proof helper.
revoke all on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) from public,anon,authenticated,service_role;
grant execute on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) to service_role;
commit;
) then return false; end if;
 if not exists(select 1 from public.vc_billing_events e where e.order_id=o.order_id
  and e.provider_payment_id=o.provider_payment_id and e.state='finished')
 or exists(select 1 from public.vc_billing_events e where e.order_id=o.order_id
  and e.provider_payment_id=o.provider_payment_id and e.state='refunded')
 then return false; end if;
 -- A newer membership pointer may be a prepaid future renewal. Only one
 -- current finished individual interval is eligible; ambiguity denies access.
 if exists(select 1 from public.vc_billing_orders x where x.user_id=p_actor and x.order_id<>p_order
  and x.plan_code=p_plan and x.billing_cycle='monthly' and x.status='finished'
  and x.paid_period_from<=cutoff and x.paid_period_until>cutoff) then return false; end if;
 return true;
end $$;
revoke all on function uhi_private.lock_current_billing_proof(uuid,text,text,timestamptz,timestamptz)
 from public,anon,authenticated,service_role;

create or replace function uhi_private.activate_paid_term(p_actor uuid,p_order text,p_plan text,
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
 if not uhi_private.lock_current_billing_proof(p_actor,p_order,p_plan,p_start,p_end)
 then return 'denied'; end if;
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

create or replace function uhi_private.revoke_paid_term(p_actor uuid,p_order text)
 returns text language plpgsql security definer set search_path='' as $$
declare t uhi_private.ai_paid_terms%rowtype; refund_actor uuid; cutoff timestamptz;
begin
 if p_actor is null or p_order is null or char_length(p_order) not between 1 and 160 then return 'denied'; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 if not found then raise exception 'BUDGET_UNAVAILABLE'; end if;
 -- Confirm the persisted provider-verified refund, not the caller's flag.
 perform 1 from public.vc_billing_orders o where o.order_id=p_order and o.user_id=p_actor
  and o.status='refunded' and o.provider_payment_id is not null
  and exists(select 1 from public.vc_billing_events e where e.order_id=o.order_id
   and e.provider_payment_id=o.provider_payment_id and e.state='refunded')
 for update of o;
 if not found then return 'denied'; end if;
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

-- Fresh isolated schema only: paid reservations bind to the current verified
-- order at reservation, and claim rechecks that same order, not a successor.
-- Approval fingerprint itself still needs explicit term binding in Python.
alter table uhi_private.dispatches add column paid_reservation boolean not null default false,
 add column paid_order_id text references uhi_private.ai_paid_terms(order_id),
 add check(paid_reservation=(paid_order_id is not null));

create or replace function uhi_private.authorize_dispatch(p_actor uuid,p_request uuid,p_auth text,p_body text,
 p_credits bigint,p_cap bigint,p_paid boolean,p_expires timestamptz) returns text
language plpgsql security definer set search_path='' as $
declare d uhi_private.dispatches%rowtype; result text; term jsonb; paid_order text;
begin
 if p_actor is null or p_request is null or p_auth is null or p_auth !~ '^[a-f0-9]{64}; never expose source proof helper.
revoke all on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) from public,anon,authenticated,service_role;
grant execute on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) to service_role;
commit;

 or p_body is null or p_body !~ '^[a-f0-9]{64}; never expose source proof helper.
revoke all on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) from public,anon,authenticated,service_role;
grant execute on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) to service_role;
commit;
 or p_expires is null then
  raise exception 'INVALID_DISPATCH';
 end if;
 if p_cap is null or p_cap not between 1 and 1000000000000 or p_credits is null
 or p_credits not between 1 and 10000000 or p_credits < (p_cap+999)/1000
 then raise exception 'INVALID_CREDIT_CAP'; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 select * into d from uhi_private.dispatches where actor=p_actor and request_id=p_request;
 if found then
  if d.paid_reservation is distinct from p_paid or d.authorization_sha256<>p_auth or d.body_sha256<>p_body or d.expires_at<>p_expires then
   raise exception 'AUTHORIZATION_CONFLICT'; end if;
  -- Check cap and credits against the original reservation, no new grant.
  result:=uhi_private.reserve_external(p_actor,p_request,p_auth,p_credits,p_cap,p_paid);
  if result='held_new' then raise exception 'DISPATCH_INTEGRITY'; end if;
  return 'replay_'||d.state;
 end if;
 if p_expires<=clock_timestamp() or p_expires>clock_timestamp()+interval '5 minutes'
 then raise exception 'INVALID_DISPATCH_EXPIRY'; end if;
 if p_paid is true then
  term:=uhi_private.current_paid_term(p_actor);
  paid_order:=term->>'order_id';
  if paid_order is null or not uhi_private.lock_current_billing_proof(p_actor,paid_order,term->>'plan',
   (term->>'starts_at')::timestamptz,(term->>'ends_at')::timestamptz)
  then raise exception 'PAID_TERM_UNAVAILABLE'; end if;
 end if;
 result:=uhi_private.reserve_external(p_actor,p_request,p_auth,p_credits,p_cap,p_paid);
 if result<>'held_new' then raise exception 'DISPATCH_INTEGRITY'; end if;
 insert into uhi_private.dispatches(actor,request_id,authorization_sha256,body_sha256,expires_at,paid_reservation,paid_order_id)
 values(p_actor,p_request,p_auth,p_body,p_expires,p_paid,paid_order);
 return 'ready_new';
end $;

create or replace function uhi_private.claim_dispatch(p_actor uuid,p_request uuid,p_auth text,p_body text)
 returns boolean language plpgsql security definer set search_path='' as $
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
  or not uhi_private.lock_current_billing_proof(p_actor,d0.paid_order_id,term->>'plan',
   (term->>'starts_at')::timestamptz,(term->>'ends_at')::timestamptz)
  then return false; end if;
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
  and (l.revoked_at is not null or (l.expires_at is not null and l.expires_at<=cutoff)))
 and exists(select 1 from uhi_private.export_permissions c where c.actor=d.actor and c.request_id=d.request_id
  and c.authorization_sha256=d.authorization_sha256 and c.body_sha256=d.body_sha256
  and c.granted_at is not null and c.revoked_at is null and c.expires_at>cutoff);
 return found;
end $;

-- Preserve prior service-only RPC boundary; never expose source proof helper.
revoke all on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) from public,anon,authenticated,service_role;
grant execute on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) to service_role;
commit;

 or o.pay_currency is null or o.pay_currency not in ('usdttrc20','usdterc20','btc','eth')
 or o.pay_amount is null or o.pay_amount::text !~ '^(0|[1-9][0-9]{0,31})([.][0-9]{1,18})? or o.completed_at>cutoff
 or o.completed_at>p_start or o.paid_period_from is distinct from p_start
 or o.paid_period_until is distinct from p_end or not (p_start<=cutoff and cutoff<p_end)
 or p_end-p_start>interval '32 days'
 or m.plan_code is distinct from p_plan or m.billing_cycle is distinct from 'monthly'
 or m.status is null or m.status not in ('active','cancel_at_period_end')
 or m.active_from is null or m.active_until is null or m.active_from>p_start or m.active_until<p_end
 then return false; end if;
 if not exists(select 1 from public.vc_billing_events e where e.order_id=o.order_id
  and e.provider_payment_id=o.provider_payment_id and e.state='finished')
 or exists(select 1 from public.vc_billing_events e where e.order_id=o.order_id
  and e.provider_payment_id=o.provider_payment_id and e.state='refunded')
 then return false; end if;
 -- A newer membership pointer may be a prepaid future renewal. Only one
 -- current finished individual interval is eligible; ambiguity denies access.
 if exists(select 1 from public.vc_billing_orders x where x.user_id=p_actor and x.order_id<>p_order
  and x.plan_code=p_plan and x.billing_cycle='monthly' and x.status='finished'
  and x.paid_period_from<=cutoff and x.paid_period_until>cutoff) then return false; end if;
 return true;
end $$;
revoke all on function uhi_private.lock_current_billing_proof(uuid,text,text,timestamptz,timestamptz)
 from public,anon,authenticated,service_role;

create or replace function uhi_private.activate_paid_term(p_actor uuid,p_order text,p_plan text,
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
 if not uhi_private.lock_current_billing_proof(p_actor,p_order,p_plan,p_start,p_end)
 then return 'denied'; end if;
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

create or replace function uhi_private.revoke_paid_term(p_actor uuid,p_order text)
 returns text language plpgsql security definer set search_path='' as $$
declare t uhi_private.ai_paid_terms%rowtype; refund_actor uuid; cutoff timestamptz;
begin
 if p_actor is null or p_order is null or char_length(p_order) not between 1 and 160 then return 'denied'; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 if not found then raise exception 'BUDGET_UNAVAILABLE'; end if;
 -- Confirm the persisted provider-verified refund, not the caller's flag.
 perform 1 from public.vc_billing_orders o where o.order_id=p_order and o.user_id=p_actor
  and o.status='refunded' and o.provider_payment_id is not null
  and exists(select 1 from public.vc_billing_events e where e.order_id=o.order_id
   and e.provider_payment_id=o.provider_payment_id and e.state='refunded')
 for update of o;
 if not found then return 'denied'; end if;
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

-- Fresh isolated schema only: paid reservations bind to the current verified
-- order at reservation, and claim rechecks that same order, not a successor.
-- Approval fingerprint itself still needs explicit term binding in Python.
alter table uhi_private.dispatches add column paid_reservation boolean not null default false,
 add column paid_order_id text references uhi_private.ai_paid_terms(order_id),
 add check(paid_reservation=(paid_order_id is not null));

create or replace function uhi_private.authorize_dispatch(p_actor uuid,p_request uuid,p_auth text,p_body text,
 p_credits bigint,p_cap bigint,p_paid boolean,p_expires timestamptz) returns text
language plpgsql security definer set search_path='' as $
declare d uhi_private.dispatches%rowtype; result text; term jsonb; paid_order text;
begin
 if p_actor is null or p_request is null or p_auth is null or p_auth !~ '^[a-f0-9]{64}; never expose source proof helper.
revoke all on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) from public,anon,authenticated,service_role;
grant execute on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) to service_role;
commit;

 or p_body is null or p_body !~ '^[a-f0-9]{64}; never expose source proof helper.
revoke all on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) from public,anon,authenticated,service_role;
grant execute on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) to service_role;
commit;
 or p_expires is null then
  raise exception 'INVALID_DISPATCH';
 end if;
 if p_cap is null or p_cap not between 1 and 1000000000000 or p_credits is null
 or p_credits not between 1 and 10000000 or p_credits < (p_cap+999)/1000
 then raise exception 'INVALID_CREDIT_CAP'; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 select * into d from uhi_private.dispatches where actor=p_actor and request_id=p_request;
 if found then
  if d.paid_reservation is distinct from p_paid or d.authorization_sha256<>p_auth or d.body_sha256<>p_body or d.expires_at<>p_expires then
   raise exception 'AUTHORIZATION_CONFLICT'; end if;
  -- Check cap and credits against the original reservation, no new grant.
  result:=uhi_private.reserve_external(p_actor,p_request,p_auth,p_credits,p_cap,p_paid);
  if result='held_new' then raise exception 'DISPATCH_INTEGRITY'; end if;
  return 'replay_'||d.state;
 end if;
 if p_expires<=clock_timestamp() or p_expires>clock_timestamp()+interval '5 minutes'
 then raise exception 'INVALID_DISPATCH_EXPIRY'; end if;
 if p_paid is true then
  term:=uhi_private.current_paid_term(p_actor);
  paid_order:=term->>'order_id';
  if paid_order is null or not uhi_private.lock_current_billing_proof(p_actor,paid_order,term->>'plan',
   (term->>'starts_at')::timestamptz,(term->>'ends_at')::timestamptz)
  then raise exception 'PAID_TERM_UNAVAILABLE'; end if;
 end if;
 result:=uhi_private.reserve_external(p_actor,p_request,p_auth,p_credits,p_cap,p_paid);
 if result<>'held_new' then raise exception 'DISPATCH_INTEGRITY'; end if;
 insert into uhi_private.dispatches(actor,request_id,authorization_sha256,body_sha256,expires_at,paid_reservation,paid_order_id)
 values(p_actor,p_request,p_auth,p_body,p_expires,p_paid,paid_order);
 return 'ready_new';
end $;

create or replace function uhi_private.claim_dispatch(p_actor uuid,p_request uuid,p_auth text,p_body text)
 returns boolean language plpgsql security definer set search_path='' as $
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
  or not uhi_private.lock_current_billing_proof(p_actor,d0.paid_order_id,term->>'plan',
   (term->>'starts_at')::timestamptz,(term->>'ends_at')::timestamptz)
  then return false; end if;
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
  and (l.revoked_at is not null or (l.expires_at is not null and l.expires_at<=cutoff)))
 and exists(select 1 from uhi_private.export_permissions c where c.actor=d.actor and c.request_id=d.request_id
  and c.authorization_sha256=d.authorization_sha256 and c.body_sha256=d.body_sha256
  and c.granted_at is not null and c.revoked_at is null and c.expires_at>cutoff);
 return found;
end $;

-- Preserve prior service-only RPC boundary; never expose source proof helper.
revoke all on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) from public,anon,authenticated,service_role;
grant execute on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) to service_role;
commit;

 or o.completed_at is null or o.completed_at>cutoff
 or o.completed_at>p_start or o.paid_period_from is distinct from p_start
 or o.paid_period_until is distinct from p_end or not (p_start<=cutoff and cutoff<p_end)
 or p_end-p_start>interval '32 days'
 or m.plan_code is distinct from p_plan or m.billing_cycle is distinct from 'monthly'
 or m.status is null or m.status not in ('active','cancel_at_period_end')
 or m.active_from is null or m.active_until is null or m.active_from>p_start or m.active_until<p_end
 then return false; end if;
 if not exists(select 1 from public.vc_billing_events e where e.order_id=o.order_id
  and e.provider_payment_id=o.provider_payment_id and e.state='finished')
 or exists(select 1 from public.vc_billing_events e where e.order_id=o.order_id
  and e.provider_payment_id=o.provider_payment_id and e.state='refunded')
 then return false; end if;
 -- A newer membership pointer may be a prepaid future renewal. Only one
 -- current finished individual interval is eligible; ambiguity denies access.
 if exists(select 1 from public.vc_billing_orders x where x.user_id=p_actor and x.order_id<>p_order
  and x.plan_code=p_plan and x.billing_cycle='monthly' and x.status='finished'
  and x.paid_period_from<=cutoff and x.paid_period_until>cutoff) then return false; end if;
 return true;
end $$;
revoke all on function uhi_private.lock_current_billing_proof(uuid,text,text,timestamptz,timestamptz)
 from public,anon,authenticated,service_role;

create or replace function uhi_private.activate_paid_term(p_actor uuid,p_order text,p_plan text,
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
 if not uhi_private.lock_current_billing_proof(p_actor,p_order,p_plan,p_start,p_end)
 then return 'denied'; end if;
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

create or replace function uhi_private.revoke_paid_term(p_actor uuid,p_order text)
 returns text language plpgsql security definer set search_path='' as $$
declare t uhi_private.ai_paid_terms%rowtype; refund_actor uuid; cutoff timestamptz;
begin
 if p_actor is null or p_order is null or char_length(p_order) not between 1 and 160 then return 'denied'; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 if not found then raise exception 'BUDGET_UNAVAILABLE'; end if;
 -- Confirm the persisted provider-verified refund, not the caller's flag.
 perform 1 from public.vc_billing_orders o where o.order_id=p_order and o.user_id=p_actor
  and o.status='refunded' and o.provider_payment_id is not null
  and exists(select 1 from public.vc_billing_events e where e.order_id=o.order_id
   and e.provider_payment_id=o.provider_payment_id and e.state='refunded')
 for update of o;
 if not found then return 'denied'; end if;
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

-- Fresh isolated schema only: paid reservations bind to the current verified
-- order at reservation, and claim rechecks that same order, not a successor.
-- Approval fingerprint itself still needs explicit term binding in Python.
alter table uhi_private.dispatches add column paid_reservation boolean not null default false,
 add column paid_order_id text references uhi_private.ai_paid_terms(order_id),
 add check(paid_reservation=(paid_order_id is not null));

create or replace function uhi_private.authorize_dispatch(p_actor uuid,p_request uuid,p_auth text,p_body text,
 p_credits bigint,p_cap bigint,p_paid boolean,p_expires timestamptz) returns text
language plpgsql security definer set search_path='' as $
declare d uhi_private.dispatches%rowtype; result text; term jsonb; paid_order text;
begin
 if p_actor is null or p_request is null or p_auth is null or p_auth !~ '^[a-f0-9]{64}; never expose source proof helper.
revoke all on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) from public,anon,authenticated,service_role;
grant execute on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) to service_role;
commit;

 or p_body is null or p_body !~ '^[a-f0-9]{64}; never expose source proof helper.
revoke all on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) from public,anon,authenticated,service_role;
grant execute on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) to service_role;
commit;
 or p_expires is null then
  raise exception 'INVALID_DISPATCH';
 end if;
 if p_cap is null or p_cap not between 1 and 1000000000000 or p_credits is null
 or p_credits not between 1 and 10000000 or p_credits < (p_cap+999)/1000
 then raise exception 'INVALID_CREDIT_CAP'; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 select * into d from uhi_private.dispatches where actor=p_actor and request_id=p_request;
 if found then
  if d.paid_reservation is distinct from p_paid or d.authorization_sha256<>p_auth or d.body_sha256<>p_body or d.expires_at<>p_expires then
   raise exception 'AUTHORIZATION_CONFLICT'; end if;
  -- Check cap and credits against the original reservation, no new grant.
  result:=uhi_private.reserve_external(p_actor,p_request,p_auth,p_credits,p_cap,p_paid);
  if result='held_new' then raise exception 'DISPATCH_INTEGRITY'; end if;
  return 'replay_'||d.state;
 end if;
 if p_expires<=clock_timestamp() or p_expires>clock_timestamp()+interval '5 minutes'
 then raise exception 'INVALID_DISPATCH_EXPIRY'; end if;
 if p_paid is true then
  term:=uhi_private.current_paid_term(p_actor);
  paid_order:=term->>'order_id';
  if paid_order is null or not uhi_private.lock_current_billing_proof(p_actor,paid_order,term->>'plan',
   (term->>'starts_at')::timestamptz,(term->>'ends_at')::timestamptz)
  then raise exception 'PAID_TERM_UNAVAILABLE'; end if;
 end if;
 result:=uhi_private.reserve_external(p_actor,p_request,p_auth,p_credits,p_cap,p_paid);
 if result<>'held_new' then raise exception 'DISPATCH_INTEGRITY'; end if;
 insert into uhi_private.dispatches(actor,request_id,authorization_sha256,body_sha256,expires_at,paid_reservation,paid_order_id)
 values(p_actor,p_request,p_auth,p_body,p_expires,p_paid,paid_order);
 return 'ready_new';
end $;

create or replace function uhi_private.claim_dispatch(p_actor uuid,p_request uuid,p_auth text,p_body text)
 returns boolean language plpgsql security definer set search_path='' as $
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
  or not uhi_private.lock_current_billing_proof(p_actor,d0.paid_order_id,term->>'plan',
   (term->>'starts_at')::timestamptz,(term->>'ends_at')::timestamptz)
  then return false; end if;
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
  and (l.revoked_at is not null or (l.expires_at is not null and l.expires_at<=cutoff)))
 and exists(select 1 from uhi_private.export_permissions c where c.actor=d.actor and c.request_id=d.request_id
  and c.authorization_sha256=d.authorization_sha256 and c.body_sha256=d.body_sha256
  and c.granted_at is not null and c.revoked_at is null and c.expires_at>cutoff);
 return found;
end $;

-- Preserve prior service-only RPC boundary; never expose source proof helper.
revoke all on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) from public,anon,authenticated,service_role;
grant execute on function uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text),
 uhi_private.revoke_paid_term(uuid,text) to service_role;
commit;
