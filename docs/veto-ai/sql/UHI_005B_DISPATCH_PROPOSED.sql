-- PROPOSED ONLY after 004A/004B in isolated consumer DB.
-- No network or public API. Dedicated trusted server roles only.
begin;
create table uhi_private.dispatches (
 actor uuid not null, request_id uuid not null,
 authorization_sha256 text not null check(authorization_sha256 ~ '^[a-f0-9]{64}$'),
 body_sha256 text not null check(body_sha256 ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz not null,
 state text not null default 'ready' check(state in ('ready','claimed','uncertain','settled','over_cap','cancelled')),
 claimed_at timestamptz,
 generation_id text unique check(generation_id ~ '^gen-[A-Za-z0-9_-]{1,180}$'),
 receipt_sha256 text check(receipt_sha256 ~ '^[a-f0-9]{64}$'),
 primary key(actor,request_id),
 foreign key(actor,request_id) references uhi_private.cost_holds(actor,request_id),
 check((state in ('ready','cancelled') and claimed_at is null) or
       (state in ('claimed','uncertain','settled','over_cap') and claimed_at is not null)),
 check((state in ('settled','over_cap') and generation_id is not null and receipt_sha256 is not null)
       or (state not in ('settled','over_cap') and receipt_sha256 is null))
);
alter table uhi_private.dispatches enable row level security;
revoke all on uhi_private.dispatches from public,anon,authenticated,service_role;
-- Prevent trusted callers accidentally bypassing the dispatch state machine.
revoke execute on function uhi_private.reserve_external(uuid,uuid,text,bigint,bigint,boolean),
 uhi_private.settle_external(uuid,uuid,bigint,bigint,text) from service_role;

-- Trusted server must independently validate identity/entitlements, current model
-- endpoint, cost cap, exact export consent and data scope before issuing.
-- Auth digest binds all execution fields, not just exported body.
create function uhi_private.authorize_dispatch(p_actor uuid,p_request uuid,p_auth text,p_body text,
 p_credits bigint,p_cap bigint,p_paid boolean,p_expires timestamptz) returns text
language plpgsql security definer set search_path='' as $$
declare d uhi_private.dispatches%rowtype; result text;
begin
 if p_actor is null or p_request is null or p_auth is null or p_auth !~ '^[a-f0-9]{64}$'
 or p_body is null or p_body !~ '^[a-f0-9]{64}$' or p_expires is null then
  raise exception 'INVALID_DISPATCH';
 end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 select * into d from uhi_private.dispatches where actor=p_actor and request_id=p_request;
 if found then
  if d.authorization_sha256<>p_auth or d.body_sha256<>p_body or d.expires_at<>p_expires then
   raise exception 'AUTHORIZATION_CONFLICT'; end if;
  -- Check cap and credits against the original reservation, no new grant.
  result:=uhi_private.reserve_external(p_actor,p_request,p_auth,p_credits,p_cap,p_paid);
  if result='held_new' then raise exception 'DISPATCH_INTEGRITY'; end if;
  return 'replay_'||d.state;
 end if;
 if p_expires<=clock_timestamp() or p_expires>clock_timestamp()+interval '5 minutes'
 then raise exception 'INVALID_DISPATCH_EXPIRY'; end if;
 result:=uhi_private.reserve_external(p_actor,p_request,p_auth,p_credits,p_cap,p_paid);
 if result<>'held_new' then raise exception 'DISPATCH_INTEGRITY'; end if;
 insert into uhi_private.dispatches(actor,request_id,authorization_sha256,body_sha256,expires_at)
 values(p_actor,p_request,p_auth,p_body,p_expires);
 return 'ready_new';
end $$;

-- A lost commit acknowledgement is never permission to retry an external POST.
create function uhi_private.claim_dispatch(p_actor uuid,p_request uuid,p_auth text,p_body text)
 returns boolean language plpgsql security definer set search_path='' as $$
declare b uhi_private.company_budget%rowtype;
begin
 select * into b from uhi_private.company_budget where singleton for update;
 if not found or not b.enabled then return false; end if;
 update uhi_private.dispatches d set state='claimed',claimed_at=clock_timestamp()
 where d.actor=p_actor and d.request_id=p_request and d.state='ready'
 and d.authorization_sha256=p_auth and d.body_sha256=p_body and d.expires_at>clock_timestamp()
 and exists(select 1 from uhi_private.cost_holds h where h.actor=d.actor and h.request_id=d.request_id and h.state='held')
 and exists(select 1 from uhi_private.requests r where r.actor=d.actor and r.request_id=d.request_id and r.state='held');
 return found;
end $$;

-- Bind the observed generation durably before the first provisional delta.
-- The exact claimed request stays claimed; never converts ready to claimed.
create function uhi_private.bind_generation(p_actor uuid,p_request uuid,p_auth text,p_generation text)
 returns boolean language plpgsql security definer set search_path='' as $
declare d uhi_private.dispatches%rowtype;
begin
 if p_generation is null or p_generation !~ '^gen-[A-Za-z0-9_-]{1,180}(p_actor uuid,p_request uuid,p_auth text,p_generation text)
 returns text language plpgsql security definer set search_path='' as $$
declare d uhi_private.dispatches%rowtype;
begin
 perform 1 from uhi_private.company_budget where singleton for update;
 select * into d from uhi_private.dispatches where actor=p_actor and request_id=p_request for update;
 if not found or d.authorization_sha256 is distinct from p_auth then raise exception 'DISPATCH_NOT_FOUND'; end if;
 if p_generation is not null and p_generation !~ '^gen-[A-Za-z0-9_-]{1,180}$'
 then raise exception 'INVALID_GENERATION'; end if;
 if d.generation_id is not null and p_generation is not null and d.generation_id<>p_generation
 then raise exception 'GENERATION_CONFLICT'; end if;
 if d.state in ('settled','over_cap') then return d.state; end if;
 if d.state not in ('claimed','uncertain') then raise exception 'NOT_DISPATCHED'; end if;
 update uhi_private.dispatches set state='uncertain',generation_id=coalesce(d.generation_id,p_generation)
 where actor=p_actor and request_id=p_request;
 return 'uncertain';
end $$;

create function uhi_private.record_dispatch(p_actor uuid,p_request uuid,p_auth text,p_generation text,
 p_credits bigint,p_actual bigint,p_receipt text) returns text
language plpgsql security definer set search_path='' as $$
declare d uhi_private.dispatches%rowtype; result text;
begin
 if p_generation is null or p_generation !~ '^gen-[A-Za-z0-9_-]{1,180}$'
 or p_receipt is null or p_receipt !~ '^[a-f0-9]{64}$'
 then raise exception 'INVALID_GENERATION_RECEIPT'; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 select * into d from uhi_private.dispatches where actor=p_actor and request_id=p_request for update;
 if not found or d.authorization_sha256 is distinct from p_auth then raise exception 'DISPATCH_NOT_FOUND'; end if;
 if d.generation_id is not null and d.generation_id<>p_generation then raise exception 'GENERATION_CONFLICT'; end if;
 if d.receipt_sha256 is not null and d.receipt_sha256<>p_receipt then raise exception 'RECEIPT_CONFLICT'; end if;
 if d.state not in ('claimed','uncertain','settled','over_cap') then raise exception 'NOT_DISPATCHED'; end if;
 -- Global uniqueness binds a provider generation to exactly one local request.
 update uhi_private.dispatches set generation_id=p_generation where actor=p_actor and request_id=p_request;
 result:=uhi_private.settle_external(p_actor,p_request,p_credits,p_actual,p_receipt);
 if result not in ('settled_new','replay_settled','reconciliation_required') then raise exception 'SETTLEMENT_INTEGRITY'; end if;
 update uhi_private.dispatches set state=case when result='reconciliation_required' then 'over_cap' else 'settled' end,
 receipt_sha256=p_receipt where actor=p_actor and request_id=p_request;
 return result;
end $$;

-- Only a never-claimed request can be released without provider receipt.
-- After claim, cancellation does not imply zero usage.
create function uhi_private.cancel_ready_dispatch(p_actor uuid,p_request uuid,p_auth text)
 returns text language plpgsql security definer set search_path='' as $$
declare d uhi_private.dispatches%rowtype; result text;
begin
 perform 1 from uhi_private.company_budget where singleton for update;
 select * into d from uhi_private.dispatches where actor=p_actor and request_id=p_request for update;
 if not found or d.authorization_sha256 is distinct from p_auth then raise exception 'DISPATCH_NOT_FOUND'; end if;
 if d.state='cancelled' then return 'replay_cancelled'; end if;
 if d.state<>'ready' then return 'RECONCILIATION_REQUIRED'; end if;
 result:=uhi_private.settle_external(p_actor,p_request,0,0,d.authorization_sha256);
 if result<>'settled_new' then raise exception 'CANCEL_INTEGRITY'; end if;
 update uhi_private.dispatches set state='cancelled' where actor=p_actor and request_id=p_request;
 return 'cancelled_new';
end $$;

revoke all on function uhi_private.authorize_dispatch(uuid,uuid,text,text,bigint,bigint,boolean,timestamptz),
 uhi_private.claim_dispatch(uuid,uuid,text,text), uhi_private.bind_generation(uuid,uuid,text,text),
 uhi_private.mark_uncertain(uuid,uuid,text,text),
 uhi_private.record_dispatch(uuid,uuid,text,text,bigint,bigint,text),
 uhi_private.cancel_ready_dispatch(uuid,uuid,text) from public,anon,authenticated;
grant execute on function uhi_private.authorize_dispatch(uuid,uuid,text,text,bigint,bigint,boolean,timestamptz),
 uhi_private.claim_dispatch(uuid,uuid,text,text), uhi_private.bind_generation(uuid,uuid,text,text),
 uhi_private.mark_uncertain(uuid,uuid,text,text),
 uhi_private.record_dispatch(uuid,uuid,text,text,bigint,bigint,text),
 uhi_private.cancel_ready_dispatch(uuid,uuid,text) to service_role;
commit;
 then return false; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 select * into d from uhi_private.dispatches where actor=p_actor and request_id=p_request for update;
 if not found or d.authorization_sha256 is distinct from p_auth or d.state<>'claimed' then return false; end if;
 if not exists(select 1 from uhi_private.cost_holds h where h.actor=p_actor and h.request_id=p_request and h.state='held')
 or not exists(select 1 from uhi_private.requests r where r.actor=p_actor and r.request_id=p_request and r.state='held')
 then return false; end if;
 if d.generation_id is not null then return d.generation_id=p_generation; end if;
 if exists(select 1 from uhi_private.dispatches x where x.generation_id=p_generation) then return false; end if;
 update uhi_private.dispatches set generation_id=p_generation where actor=p_actor and request_id=p_request;
 return true;
end $;

create function uhi_private.mark_uncertain(p_actor uuid,p_request uuid,p_auth text,p_generation text)
 returns text language plpgsql security definer set search_path='' as $$
declare d uhi_private.dispatches%rowtype;
begin
 perform 1 from uhi_private.company_budget where singleton for update;
 select * into d from uhi_private.dispatches where actor=p_actor and request_id=p_request for update;
 if not found or d.authorization_sha256 is distinct from p_auth then raise exception 'DISPATCH_NOT_FOUND'; end if;
 if p_generation is not null and p_generation !~ '^gen-[A-Za-z0-9_-]{1,180}$'
 then raise exception 'INVALID_GENERATION'; end if;
 if d.generation_id is not null and p_generation is not null and d.generation_id<>p_generation
 then raise exception 'GENERATION_CONFLICT'; end if;
 if d.state in ('settled','over_cap') then return d.state; end if;
 if d.state not in ('claimed','uncertain') then raise exception 'NOT_DISPATCHED'; end if;
 update uhi_private.dispatches set state='uncertain',generation_id=coalesce(d.generation_id,p_generation)
 where actor=p_actor and request_id=p_request;
 return 'uncertain';
end $$;

create function uhi_private.record_dispatch(p_actor uuid,p_request uuid,p_auth text,p_generation text,
 p_credits bigint,p_actual bigint,p_receipt text) returns text
language plpgsql security definer set search_path='' as $$
declare d uhi_private.dispatches%rowtype; result text;
begin
 if p_generation is null or p_generation !~ '^gen-[A-Za-z0-9_-]{1,180}$'
 or p_receipt is null or p_receipt !~ '^[a-f0-9]{64}$'
 then raise exception 'INVALID_GENERATION_RECEIPT'; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 select * into d from uhi_private.dispatches where actor=p_actor and request_id=p_request for update;
 if not found or d.authorization_sha256 is distinct from p_auth then raise exception 'DISPATCH_NOT_FOUND'; end if;
 if d.generation_id is not null and d.generation_id<>p_generation then raise exception 'GENERATION_CONFLICT'; end if;
 if d.receipt_sha256 is not null and d.receipt_sha256<>p_receipt then raise exception 'RECEIPT_CONFLICT'; end if;
 if d.state not in ('claimed','uncertain','settled','over_cap') then raise exception 'NOT_DISPATCHED'; end if;
 -- Global uniqueness binds a provider generation to exactly one local request.
 update uhi_private.dispatches set generation_id=p_generation where actor=p_actor and request_id=p_request;
 result:=uhi_private.settle_external(p_actor,p_request,p_credits,p_actual,p_receipt);
 if result not in ('settled_new','replay_settled','reconciliation_required') then raise exception 'SETTLEMENT_INTEGRITY'; end if;
 update uhi_private.dispatches set state=case when result='reconciliation_required' then 'over_cap' else 'settled' end,
 receipt_sha256=p_receipt where actor=p_actor and request_id=p_request;
 return result;
end $$;

-- Only a never-claimed request can be released without provider receipt.
-- After claim, cancellation does not imply zero usage.
create function uhi_private.cancel_ready_dispatch(p_actor uuid,p_request uuid,p_auth text)
 returns text language plpgsql security definer set search_path='' as $$
declare d uhi_private.dispatches%rowtype; result text;
begin
 perform 1 from uhi_private.company_budget where singleton for update;
 select * into d from uhi_private.dispatches where actor=p_actor and request_id=p_request for update;
 if not found or d.authorization_sha256 is distinct from p_auth then raise exception 'DISPATCH_NOT_FOUND'; end if;
 if d.state='cancelled' then return 'replay_cancelled'; end if;
 if d.state<>'ready' then return 'RECONCILIATION_REQUIRED'; end if;
 result:=uhi_private.settle_external(p_actor,p_request,0,0,d.authorization_sha256);
 if result<>'settled_new' then raise exception 'CANCEL_INTEGRITY'; end if;
 update uhi_private.dispatches set state='cancelled' where actor=p_actor and request_id=p_request;
 return 'cancelled_new';
end $$;

revoke all on function uhi_private.authorize_dispatch(uuid,uuid,text,text,bigint,bigint,boolean,timestamptz),
 uhi_private.claim_dispatch(uuid,uuid,text,text), uhi_private.bind_generation(uuid,uuid,text,text),
 uhi_private.mark_uncertain(uuid,uuid,text,text),
 uhi_private.record_dispatch(uuid,uuid,text,text,bigint,bigint,text),
 uhi_private.cancel_ready_dispatch(uuid,uuid,text) from public,anon,authenticated;
grant execute on function uhi_private.authorize_dispatch(uuid,uuid,text,text,bigint,bigint,boolean,timestamptz),
 uhi_private.claim_dispatch(uuid,uuid,text,text), uhi_private.bind_generation(uuid,uuid,text,text),
 uhi_private.mark_uncertain(uuid,uuid,text,text),
 uhi_private.record_dispatch(uuid,uuid,text,text,bigint,bigint,text),
 uhi_private.cancel_ready_dispatch(uuid,uuid,text) to service_role;
commit;
