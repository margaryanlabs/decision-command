-- PROPOSED ONLY, after 009F/009H/009I3. Fresh isolated schema, not a live migration.
-- Server must verify owner, conversation ownership and separate storage consent.
-- No prompt, private financial context or native-memory write.
begin;
create table uhi_private.storage_permissions (
 actor uuid not null, request_id uuid not null, conversation_id uuid not null,
 authorization_sha256 text not null check(authorization_sha256 ~ '^[a-f0-9]{64}$'),
 locale text check(locale in ('ru','en')),
 consent_revision text check(consent_revision ~ '^[a-f0-9]{64}$'),
 write_until timestamptz, retain_until timestamptz,
 granted_at timestamptz, revoked_at timestamptz,
 primary key(actor,request_id),
 foreign key(actor,request_id) references uhi_private.dispatches(actor,request_id),
 check(granted_at is not null or revoked_at is not null),
 check(granted_at is null or (locale is not null and consent_revision is not null
  and write_until is not null and retain_until is not null
  and granted_at<write_until and write_until<=retain_until))
);
alter table uhi_private.storage_permissions enable row level security;
revoke all on uhi_private.storage_permissions from public,anon,authenticated,service_role;

create function uhi_private.grant_storage_permission(p_actor uuid,p_request uuid,p_auth text,
 p_conversation uuid,p_locale text,p_revision text,p_write_until timestamptz,p_retain_until timestamptz)
 returns boolean language plpgsql security definer set search_path='' as $$
declare d uhi_private.dispatches%rowtype; c uhi_private.storage_permissions%rowtype; cutoff timestamptz;
begin
 if p_conversation is null or p_locale is null or p_locale not in ('ru','en')
 or p_revision is null or p_revision !~ '^[a-f0-9]{64}$'
 or p_write_until is null or p_retain_until is null
 or not isfinite(p_write_until) or not isfinite(p_retain_until) then return false; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 if not found then return false; end if;
 cutoff:=clock_timestamp();
 select * into d from uhi_private.dispatches where actor=p_actor and request_id=p_request for update;
 if not found or d.state<>'ready' or d.authorization_sha256 is distinct from p_auth
 or p_write_until<=cutoff or p_write_until>d.expires_at or p_retain_until<p_write_until
 then return false; end if;
 select * into c from uhi_private.storage_permissions where actor=p_actor and request_id=p_request;
 if found then
  return c.revoked_at is null and c.granted_at is not null and c.conversation_id=p_conversation
   and c.locale=p_locale and c.consent_revision=p_revision and c.write_until=p_write_until
   and c.retain_until=p_retain_until;
 end if;
 insert into uhi_private.storage_permissions(actor,request_id,conversation_id,authorization_sha256,
 locale,consent_revision,write_until,retain_until,granted_at)
 values(p_actor,p_request,p_conversation,p_auth,p_locale,p_revision,p_write_until,p_retain_until,cutoff);
 return true;
end $$;

-- Financial settlement is independent of the permission to persist answer text.
-- Lock order matches claim, revoke and budget operations.
create or replace function uhi_private.record_hybrid_response(p_actor uuid,p_request uuid,p_auth text,
 p_generation text,p_credits bigint,p_actual bigint,p_receipt text,p_conversation uuid,
 p_locale text,p_answer text) returns text
language plpgsql security definer set search_path='' as $$
declare result text; r uhi_private.hybrid_responses%rowtype; c uhi_private.storage_permissions%rowtype;
begin
 perform 1 from uhi_private.company_budget where singleton for update;
 if not found then raise exception 'BUDGET_UNAVAILABLE'; end if;
 result:=uhi_private.record_dispatch(p_actor,p_request,p_auth,p_generation,p_credits,p_actual,p_receipt);
 if result='reconciliation_required' then return result; end if;
 if result not in ('settled_new','replay_settled') then raise exception 'RESPONSE_SETTLEMENT_INTEGRITY'; end if;
 select * into c from uhi_private.storage_permissions where actor=p_actor and request_id=p_request;
 if not found or c.revoked_at is not null or c.granted_at is null
 or c.authorization_sha256 is distinct from p_auth or c.conversation_id is distinct from p_conversation
 or c.locale is distinct from p_locale or c.retain_until<=clock_timestamp()
 then return 'response_unavailable'; end if;
 if result='settled_new' and c.write_until<=clock_timestamp() then return 'response_unavailable'; end if;
 if p_answer is null or char_length(p_answer) not between 1 and 100000
 or octet_length(p_answer)>400000 or length(btrim(p_answer))=0
 then return 'response_unavailable'; end if;
 if result='settled_new' then
  insert into uhi_private.hybrid_responses(actor,request_id,conversation_id,locale,answer)
  values(p_actor,p_request,p_conversation,p_locale,p_answer);
  return result;
 end if;
 select * into r from uhi_private.hybrid_responses where actor=p_actor and request_id=p_request;
 if not found then return 'response_unavailable'; end if;
 if r.conversation_id is distinct from p_conversation or r.locale is distinct from p_locale
 or r.answer is distinct from p_answer then raise exception 'RESPONSE_CONFLICT'; end if;
 return 'replay_settled';
end $$;

create or replace function uhi_private.read_hybrid_response(p_actor uuid,p_request uuid,p_auth text,p_conversation uuid)
 returns text language sql stable security definer set search_path='' as $$
 select r.answer from uhi_private.hybrid_responses r
 join uhi_private.dispatches d on d.actor=r.actor and d.request_id=r.request_id
 join uhi_private.storage_permissions c on c.actor=r.actor and c.request_id=r.request_id
 where r.actor=p_actor and r.request_id=p_request and r.conversation_id=p_conversation
 and d.authorization_sha256=p_auth and d.state='settled'
 and c.authorization_sha256=d.authorization_sha256 and c.conversation_id=r.conversation_id
 and c.locale=r.locale and c.granted_at is not null and c.revoked_at is null
 and c.retain_until>statement_timestamp()
$$;

create or replace function public.uhi_recover_saved_response(p_actor uuid,p_conversation uuid,p_request uuid)
 returns jsonb language sql stable security definer set search_path='' as $$
 select pg_catalog.jsonb_build_object('locale',r.locale,'answer',r.answer)
 from uhi_private.hybrid_responses r
 join uhi_private.dispatches d on d.actor=r.actor and d.request_id=r.request_id
 join uhi_private.storage_permissions c on c.actor=r.actor and c.request_id=r.request_id
 where r.actor=p_actor and r.conversation_id=p_conversation and r.request_id=p_request
 and d.state='settled' and d.receipt_sha256 is not null
 and c.authorization_sha256=d.authorization_sha256 and c.conversation_id=r.conversation_id
 and c.locale=r.locale and c.granted_at is not null and c.revoked_at is null
 and c.retain_until>statement_timestamp()
$$;

-- Deletion also revokes the per-request storage grant. A tombstone prevents
-- a late grant or settlement from restoring the text. No financial row deleted.
create or replace function uhi_private.delete_hybrid_response(p_actor uuid,p_request uuid,p_auth text,p_conversation uuid)
 returns boolean language plpgsql security definer set search_path='' as $$
declare d uhi_private.dispatches%rowtype; c uhi_private.storage_permissions%rowtype;
begin
 if p_conversation is null then return false; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 if not found then return false; end if;
 select * into d from uhi_private.dispatches where actor=p_actor and request_id=p_request for update;
 if not found or d.authorization_sha256 is distinct from p_auth then return false; end if;
 select * into c from uhi_private.storage_permissions where actor=p_actor and request_id=p_request;
 if found and c.conversation_id is distinct from p_conversation then return false; end if;
 if exists(select 1 from uhi_private.hybrid_responses r where r.actor=p_actor and r.request_id=p_request
  and r.conversation_id is distinct from p_conversation) then return false; end if;
 insert into uhi_private.storage_permissions(actor,request_id,conversation_id,authorization_sha256,revoked_at)
 values(p_actor,p_request,p_conversation,p_auth,clock_timestamp())
 on conflict(actor,request_id) do update set revoked_at=coalesce(uhi_private.storage_permissions.revoked_at,excluded.revoked_at);
 delete from uhi_private.hybrid_responses where actor=p_actor and request_id=p_request and conversation_id=p_conversation;
 return true;
end $$;

-- Explicit bounded maintenance; no cron or external calls. Expired responses
-- are inaccessible even before physical deletion. Financial ledger is retained.
create index uhi_storage_retention_idx on uhi_private.storage_permissions(retain_until,actor,request_id)
 where revoked_at is null and granted_at is not null;

create function uhi_private.purge_expired_hybrid_responses(p_limit integer)
 returns integer language plpgsql security definer set search_path='' as $maintenance$
declare c uhi_private.storage_permissions%rowtype; cutoff timestamptz; removed integer:=0;
begin
 if p_limit is null or p_limit not between 1 and 100 then raise exception 'INVALID_PURGE_LIMIT'; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 if not found then raise exception 'BUDGET_UNAVAILABLE'; end if;
 cutoff:=clock_timestamp();
 for c in select p.* from uhi_private.storage_permissions p
 join uhi_private.hybrid_responses r on r.actor=p.actor and r.request_id=p.request_id
 where p.granted_at is not null and p.revoked_at is null and p.retain_until<=cutoff
 order by p.retain_until,p.actor,p.request_id limit p_limit
 loop
  if not uhi_private.delete_hybrid_response(c.actor,c.request_id,c.authorization_sha256,c.conversation_id)
  then raise exception 'RETENTION_PURGE_INTEGRITY'; end if;
  removed:=removed+1;
 end loop;
 return removed;
end $maintenance$;
revoke all on function uhi_private.purge_expired_hybrid_responses(integer) from public,anon,authenticated,service_role;
grant execute on function uhi_private.purge_expired_hybrid_responses(integer) to service_role;

revoke all on function uhi_private.grant_storage_permission(uuid,uuid,text,uuid,text,text,timestamptz,timestamptz),
 uhi_private.record_hybrid_response(uuid,uuid,text,text,bigint,bigint,text,uuid,text,text),
 uhi_private.read_hybrid_response(uuid,uuid,text,uuid),uhi_private.delete_hybrid_response(uuid,uuid,text,uuid),
 public.uhi_recover_saved_response(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function uhi_private.grant_storage_permission(uuid,uuid,text,uuid,text,text,timestamptz,timestamptz),
 uhi_private.record_hybrid_response(uuid,uuid,text,text,bigint,bigint,text,uuid,text,text),
 uhi_private.read_hybrid_response(uuid,uuid,text,uuid),uhi_private.delete_hybrid_response(uuid,uuid,text,uuid),
 public.uhi_recover_saved_response(uuid,uuid,uuid) to service_role;
commit;
