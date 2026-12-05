-- PROPOSED ONLY: apply after 009I13 in isolated QA. No raw prompts or keys.
-- Endpoint attestations are owner-provisioned evidence, never vendor metadata
-- treated as approval. Revisions immutable except irreversible revocation;
-- operational writer must use company lock. No live models are certified here.
begin;
create table uhi_private.endpoint_attestations (
 revision text primary key check(revision ~ '^[0-9a-f]{64}$'),
 model_id text not null check(char_length(model_id) between 3 and 200),
 provider_slug text not null check(char_length(provider_slug) between 1 and 180),
 provider_name text not null check(char_length(provider_name) between 1 and 180),
 mode text not null check(mode in ('pulse','core','apex','sigma')),
 quality_evidence_sha256 text not null check(quality_evidence_sha256 ~ '^[0-9a-f]{64}$'),
 privacy_evidence_sha256 text not null check(privacy_evidence_sha256 ~ '^[0-9a-f]{64}$'),
 streaming boolean not null,
 prompt_price_per_million bigint not null check(prompt_price_per_million between 0 and 1000000),
 completion_price_per_million bigint not null check(completion_price_per_million between 0 and 1000000),
 max_output integer not null check(max_output between 1 and 16384),
 valid_from timestamptz not null,
 valid_until timestamptz not null,
 revoked_at timestamptz,
 check(isfinite(valid_from) and isfinite(valid_until) and valid_until>valid_from)
);
create table uhi_private.request_consents (
 actor uuid not null,
 request_id uuid not null,
 body_sha256 text not null check(body_sha256 ~ '^[0-9a-f]{64}$'),
 endpoint_revision text references uhi_private.endpoint_attestations(revision),
 cap_microusd bigint check(cap_microusd between 1 and 1000000000000),
 expires_at timestamptz not null,
 granted_at timestamptz,
 revoked_at timestamptz,
 primary key(actor,request_id),
 check(isfinite(expires_at)),
 check((granted_at is not null and endpoint_revision is not null and cap_microusd is not null)
 or (granted_at is null and revoked_at is not null))
);
alter table uhi_private.endpoint_attestations enable row level security;
alter table uhi_private.request_consents enable row level security;
revoke all on uhi_private.endpoint_attestations,uhi_private.request_consents from public,anon,authenticated,service_role;

-- Only authenticated server after explicit exact consent capture may call.
-- No renewal on same request. Never accept a browser-selected revision/cap.
create function uhi_private.capture_request_consent(p_actor uuid,p_request uuid,p_body text,
 p_revision text,p_cap bigint,p_expiry timestamptz) returns boolean
language plpgsql security definer set search_path='' as $capture$
declare c uhi_private.request_consents%rowtype; cutoff timestamptz;
begin
 perform 1 from uhi_private.company_budget where singleton and enabled for update;
 if not found then return false; end if;
 cutoff:=clock_timestamp();
 if p_actor is null or p_request is null or p_body is null or p_body !~ '^[0-9a-f]{64}$'
 or p_revision is null or p_cap is null or p_cap not between 1 and 1000000000000
 or p_expiry is null or p_expiry<=cutoff or p_expiry>cutoff+interval '5 minutes'
 or not exists(select 1 from auth.users u where u.id=p_actor and u.is_anonymous is false
  and u.email_confirmed_at is not null and u.email_confirmed_at<=cutoff)
 or not exists(select 1 from uhi_private.endpoint_attestations m where m.revision=p_revision
  and m.revoked_at is null and m.valid_from<=cutoff and m.valid_until>=p_expiry)
 then return false; end if;
 select * into c from uhi_private.request_consents where actor=p_actor and request_id=p_request;
 if found then
  return c.revoked_at is null and c.granted_at is not null
   and c.body_sha256=p_body and c.endpoint_revision=p_revision and c.cap_microusd=p_cap and c.expires_at=p_expiry;
 end if;
 insert into uhi_private.request_consents(actor,request_id,body_sha256,endpoint_revision,cap_microusd,expires_at,granted_at)
 values(p_actor,p_request,p_body,p_revision,p_cap,p_expiry,cutoff);
 return true;
end $capture$;

create function uhi_private.revoke_request_consent(p_actor uuid,p_request uuid,p_body text) returns boolean
language plpgsql security definer set search_path='' as $revoke$
declare c uhi_private.request_consents%rowtype; cutoff timestamptz;
begin
 if p_actor is null or p_request is null or p_body is null or p_body !~ '^[0-9a-f]{64}$' then return false; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 if not found then return false; end if;
 cutoff:=clock_timestamp();
 select * into c from uhi_private.request_consents where actor=p_actor and request_id=p_request;
 if found and c.body_sha256 is distinct from p_body then return false; end if;
 insert into uhi_private.request_consents(actor,request_id,body_sha256,expires_at,revoked_at)
 values(p_actor,p_request,p_body,cutoff,cutoff)
 on conflict(actor,request_id) do update set revoked_at=coalesce(uhi_private.request_consents.revoked_at,excluded.revoked_at);
 return true;
end $revoke$;

-- Owner-only endpoint kill switch; shares serialization with claim.
create function uhi_private.revoke_endpoint_attestation(p_revision text) returns boolean
language plpgsql security definer set search_path='' as $endpoint_revoke$
begin
 perform 1 from uhi_private.company_budget where singleton for update;
 if not found then return false; end if;
 update uhi_private.endpoint_attestations set revoked_at=coalesce(revoked_at,clock_timestamp())
 where revision=p_revision;
 return found;
end $endpoint_revoke$;

-- Fresh joined snapshot: no endpoint supplied by browser, no permission for
-- expired/revoked evidence, no inference from an existing dispatch grant.
create function uhi_private.read_request_admission(p_actor uuid,p_request uuid,p_body text) returns jsonb
language sql stable security definer set search_path='' as $read_admission$
 select jsonb_build_object('actor',c.actor,'request_id',c.request_id,'body_sha256',c.body_sha256,
 'consent_until_ms',floor(extract(epoch from c.expires_at)*1000)::bigint,
 'endpoint_revision',m.revision,'model_id',m.model_id,'provider_slug',m.provider_slug,
 'provider_name',m.provider_name,'mode',m.mode,'streaming',m.streaming,
 'prompt_price_per_million',m.prompt_price_per_million,'completion_price_per_million',m.completion_price_per_million,
 'max_output',m.max_output,'cap_microusd',c.cap_microusd,
 'endpoint_until_ms',floor(extract(epoch from m.valid_until)*1000)::bigint)
 from uhi_private.request_consents c
 join uhi_private.endpoint_attestations m on m.revision=c.endpoint_revision
 where c.actor=p_actor and c.request_id=p_request and c.body_sha256=p_body
 and c.granted_at is not null and c.revoked_at is null and c.expires_at>statement_timestamp()
 and m.revoked_at is null and m.valid_from<=statement_timestamp() and m.valid_until>statement_timestamp()
 and exists(select 1 from uhi_private.company_budget where singleton and enabled)
 and exists(select 1 from auth.users u where u.id=p_actor and u.is_anonymous is false
 and u.email_confirmed_at is not null and u.email_confirmed_at<=statement_timestamp())
$read_admission$;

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

revoke all on function uhi_private.capture_request_consent(uuid,uuid,text,text,bigint,timestamptz),
 uhi_private.revoke_request_consent(uuid,uuid,text),uhi_private.revoke_endpoint_attestation(text),
 uhi_private.read_request_admission(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function uhi_private.capture_request_consent(uuid,uuid,text,text,bigint,timestamptz),
 uhi_private.revoke_request_consent(uuid,uuid,text),uhi_private.read_request_admission(uuid,uuid,text) to service_role;
commit;
