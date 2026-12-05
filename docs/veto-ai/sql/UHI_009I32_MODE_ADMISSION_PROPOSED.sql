-- PROPOSED ONLY after 009I31 in disposable QA. No live provider execution.
-- Fixed provisional mode policy mirrors DEFAULT_PLANS; limited-mode quotas
-- and depth binding remain separate unimplemented gates.
begin;
create function uhi_private.request_mode_allowed(p_actor uuid,p_request uuid,
 p_body text,p_paid boolean,p_order text,p_revision text,p_cutoff timestamptz)
 returns boolean language sql stable set search_path='' as $mode$
 select coalesce((
 select case
 when p_paid is false and p_order is null and p_revision is null then
  m.mode in ('pulse','core') and uhi_private.free_activation_valid(p_actor,p_cutoff)
 when p_paid is true and p_order is not null and p_revision is not null then
  (t.term->>'order_id')=p_order and (t.term->>'policy_revision')=p_revision
  and (t.term->>'starts_at')::timestamptz<=p_cutoff
  and (t.term->>'ends_at')::timestamptz>p_cutoff
  and case t.term->>'plan'
   when 'PLUS' then m.mode in ('pulse','core','apex')
   when 'PRO' then m.mode in ('pulse','core','apex','sigma')
   else false end
 else false end
 from uhi_private.request_consents c
 join uhi_private.endpoint_attestations m on m.revision=c.endpoint_revision
 cross join lateral (select uhi_private.current_paid_term(p_actor) as term) t
 where c.actor=p_actor and c.request_id=p_request and c.body_sha256=p_body
 and c.granted_at is not null and c.granted_at<=p_cutoff and c.revoked_at is null
 and c.expires_at>p_cutoff and m.revoked_at is null
 and m.valid_from<=p_cutoff and m.valid_until>p_cutoff
 ),false)
$mode$;
revoke all on function uhi_private.request_mode_allowed(uuid,uuid,text,boolean,text,text,timestamptz)
 from public,anon,authenticated,service_role;

-- The helper reads the server-attested endpoint, not a browser mode. The
-- existing company and paid billing/actor locks have already been acquired
-- before the new check. Replays remain non-dispatching.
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
 if not exists(select 1 from uhi_private.request_consents c
  join uhi_private.endpoint_attestations m on m.revision=c.endpoint_revision
  where c.actor=p_actor and c.request_id=p_request and c.body_sha256=p_body
  and c.granted_at is not null and c.revoked_at is null and c.expires_at>clock_timestamp()
  and c.cap_microusd=p_cap and m.revoked_at is null
  and m.valid_from<=clock_timestamp() and m.valid_until>clock_timestamp())
 then raise exception 'REQUEST_ADMISSION_REQUIRED'; end if;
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
 if not uhi_private.request_mode_allowed(p_actor,p_request,p_body,p_paid,p_order,p_revision,clock_timestamp())
 then raise exception 'MODE_ENTITLEMENT_REQUIRED'; end if;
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
 if not uhi_private.request_mode_allowed(p_actor,p_request,p_body,d0.paid_reservation,d0.paid_order_id,d0.paid_policy_revision,cutoff)
 then return false; end if;
 update uhi_private.dispatches d set state='claimed',claimed_at=cutoff
 where d.actor=p_actor and d.request_id=p_request and d.state='ready'
 and d.authorization_sha256=p_auth and d.body_sha256=p_body and d.expires_at>cutoff
 and exists(select 1 from uhi_private.cost_holds h where h.actor=d.actor and h.request_id=d.request_id and h.state='held')
 and exists(select 1 from uhi_private.requests r where r.actor=d.actor and r.request_id=d.request_id and r.state='held')
 and not exists(select 1 from uhi_private.allocations a
  join uhi_private.lots l on l.actor=a.actor and l.lot_id=a.lot_id
  where a.actor=d.actor and a.request_id=d.request_id
  and not uhi_private.credit_lot_eligible(l.actor,l.lot_id,d.paid_order_id,d.paid_policy_revision,cutoff))
 and exists(select 1 from uhi_private.request_consents c
  join uhi_private.endpoint_attestations m on m.revision=c.endpoint_revision
  join uhi_private.cost_holds h on h.actor=d.actor and h.request_id=d.request_id
  where c.actor=d.actor and c.request_id=d.request_id and c.body_sha256=d.body_sha256
   and c.granted_at is not null and c.revoked_at is null and c.expires_at>cutoff
   and c.cap_microusd=h.cap and m.revoked_at is null and m.valid_from<=cutoff and m.valid_until>cutoff)
 and exists(select 1 from uhi_private.export_permissions c where c.actor=d.actor and c.request_id=d.request_id
  and c.authorization_sha256=d.authorization_sha256 and c.body_sha256=d.body_sha256
  and c.granted_at is not null and c.revoked_at is null and c.expires_at>cutoff);
 return found;
end $$;
-- CREATE OR REPLACE preserves the existing RPC ACLs. No new grants.
commit;
