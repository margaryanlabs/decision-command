-- PROPOSED ONLY, after 004A/B, 005B and its baseline QA. Isolated DB only.
-- Trusted consumer server must verify identity and explicit exact export consent.
-- No raw text, browser grants, payment entitlements or live provider wiring.
begin;
create table uhi_private.export_permissions (
 actor uuid not null, request_id uuid not null,
 authorization_sha256 text not null check(authorization_sha256 ~ '^[a-f0-9]{64}$'),
 body_sha256 text not null check(body_sha256 ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz not null,
 granted_at timestamptz,
 revoked_at timestamptz,
 primary key(actor,request_id),
 foreign key(actor,request_id) references uhi_private.dispatches(actor,request_id),
 check(granted_at is not null or revoked_at is not null)
);
alter table uhi_private.export_permissions enable row level security;
revoke all on uhi_private.export_permissions from public,anon,authenticated,service_role;

-- No renewal or resurrection for the same request. Grant after reserve and
-- before claim; only a verified server consent capture may call this.
create function uhi_private.grant_export_permission(p_actor uuid,p_request uuid,p_auth text,p_body text,p_expiry timestamptz)
 returns boolean language plpgsql security definer set search_path='' as $$
declare d uhi_private.dispatches%rowtype; c uhi_private.export_permissions%rowtype; cutoff timestamptz;
begin
 perform 1 from uhi_private.company_budget where singleton for update;
 if not found then return false; end if;
 cutoff:=clock_timestamp();
 select * into d from uhi_private.dispatches where actor=p_actor and request_id=p_request for update;
 if not found or d.state<>'ready' or d.authorization_sha256 is distinct from p_auth
 or d.body_sha256 is distinct from p_body or p_expiry is null
 or p_expiry<=cutoff or p_expiry>d.expires_at then return false; end if;
 select * into c from uhi_private.export_permissions where actor=p_actor and request_id=p_request;
 if found then
  return c.revoked_at is null and c.granted_at is not null and c.expires_at=p_expiry
   and c.authorization_sha256=p_auth and c.body_sha256=p_body;
 end if;
 insert into uhi_private.export_permissions(actor,request_id,authorization_sha256,body_sha256,expires_at,granted_at)
 values(p_actor,p_request,p_auth,p_body,p_expiry,cutoff);
 return true;
end $$;

-- Revocation serializes against claim, including a tombstone before grant.
-- After claim it does not cancel provider work or refund uncertain usage.
create function uhi_private.revoke_export_permission(p_actor uuid,p_request uuid,p_auth text)
 returns boolean language plpgsql security definer set search_path='' as $$
declare d uhi_private.dispatches%rowtype;
begin
 perform 1 from uhi_private.company_budget where singleton for update;
 if not found then return false; end if;
 select * into d from uhi_private.dispatches where actor=p_actor and request_id=p_request for update;
 if not found or d.authorization_sha256 is distinct from p_auth then return false; end if;
 insert into uhi_private.export_permissions(actor,request_id,authorization_sha256,body_sha256,expires_at,revoked_at)
 values(p_actor,p_request,d.authorization_sha256,d.body_sha256,d.expires_at,clock_timestamp())
 on conflict(actor,request_id) do update set revoked_at=coalesce(uhi_private.export_permissions.revoked_at,excluded.revoked_at);
 return true;
end $$;

-- Replace existing claim, not a parallel bypassable API. Same company lock as
-- grant/revoke and budget operations. All preexisting dispatch holds still required.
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
 and exists(select 1 from uhi_private.export_permissions c where c.actor=d.actor and c.request_id=d.request_id
  and c.authorization_sha256=d.authorization_sha256 and c.body_sha256=d.body_sha256
  and c.granted_at is not null and c.revoked_at is null and c.expires_at>cutoff);
 return found;
end $$;

revoke all on function uhi_private.grant_export_permission(uuid,uuid,text,text,timestamptz),
 uhi_private.revoke_export_permission(uuid,uuid,text),uhi_private.claim_dispatch(uuid,uuid,text,text)
 from public,anon,authenticated,service_role;
grant execute on function uhi_private.grant_export_permission(uuid,uuid,text,text,timestamptz),
 uhi_private.revoke_export_permission(uuid,uuid,text),uhi_private.claim_dispatch(uuid,uuid,text,text) to service_role;
commit;
