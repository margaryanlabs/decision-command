-- PROPOSED ONLY. Consumer DB after 004A/B and repaired 005B.
-- No raw prompt, native financial evidence, or public access. Trusted server
-- must verify separate storage/read/delete consent and conversation ownership.
begin;
create table uhi_private.hybrid_responses (
 actor uuid not null, request_id uuid not null, conversation_id uuid not null,
 locale text not null check(locale in ('ru','en')),
 answer text not null check(char_length(answer) between 1 and 100000
   and octet_length(answer)<=400000 and length(btrim(answer))>0),
 created_at timestamptz not null default clock_timestamp(),
 primary key(actor,request_id),
 foreign key(actor,request_id) references uhi_private.dispatches(actor,request_id)
);
alter table uhi_private.hybrid_responses enable row level security;
revoke all on uhi_private.hybrid_responses from public,anon,authenticated,service_role;
create index hybrid_response_conversation_idx on uhi_private.hybrid_responses(actor,conversation_id,created_at);

-- The existing settlement and answer insert succeed or roll back together.
-- No answer is restored from replay after deletion or a settlement without text.
create function uhi_private.record_hybrid_response(p_actor uuid,p_request uuid,p_auth text,
 p_generation text,p_credits bigint,p_actual bigint,p_receipt text,p_conversation uuid,
 p_locale text,p_answer text) returns text
language plpgsql security definer set search_path='' as $$
declare result text; r uhi_private.hybrid_responses%rowtype;
begin
 if p_conversation is null or p_locale is null or p_locale not in ('ru','en')
 or p_answer is null or char_length(p_answer) not between 1 and 100000
 or octet_length(p_answer)>400000 or length(btrim(p_answer))=0
 then raise exception 'INVALID_RESPONSE'; end if;
 result:=uhi_private.record_dispatch(p_actor,p_request,p_auth,p_generation,p_credits,p_actual,p_receipt);
 if result='reconciliation_required' then return result; end if;
 if result='settled_new' then
  insert into uhi_private.hybrid_responses(actor,request_id,conversation_id,locale,answer)
   values(p_actor,p_request,p_conversation,p_locale,p_answer);
  return result;
 end if;
 if result<>'replay_settled' then raise exception 'RESPONSE_SETTLEMENT_INTEGRITY'; end if;
 select * into r from uhi_private.hybrid_responses where actor=p_actor and request_id=p_request;
 if not found then return 'response_unavailable'; end if;
 if r.conversation_id is distinct from p_conversation or r.locale is distinct from p_locale
 or r.answer is distinct from p_answer then raise exception 'RESPONSE_CONFLICT'; end if;
 return 'replay_settled';
end $$;

create function uhi_private.read_hybrid_response(p_actor uuid,p_request uuid,p_auth text,p_conversation uuid)
 returns text language sql stable security definer set search_path='' as $$
 select r.answer from uhi_private.hybrid_responses r
 join uhi_private.dispatches d on d.actor=r.actor and d.request_id=r.request_id
 where r.actor=p_actor and r.request_id=p_request and r.conversation_id=p_conversation
 and d.authorization_sha256=p_auth and d.state='settled'
$$;

create function uhi_private.delete_hybrid_response(p_actor uuid,p_request uuid,p_auth text,p_conversation uuid)
 returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform 1 from uhi_private.company_budget where singleton for update;
 delete from uhi_private.hybrid_responses r using uhi_private.dispatches d
 where r.actor=p_actor and r.request_id=p_request and r.conversation_id=p_conversation
 and d.actor=r.actor and d.request_id=r.request_id and d.authorization_sha256=p_auth
 and d.state='settled';
 return found;
end $$;

revoke all on function uhi_private.record_hybrid_response(uuid,uuid,text,text,bigint,bigint,text,uuid,text,text),
 uhi_private.read_hybrid_response(uuid,uuid,text,uuid),
 uhi_private.delete_hybrid_response(uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function uhi_private.record_hybrid_response(uuid,uuid,text,text,bigint,bigint,text,uuid,text,text),
 uhi_private.read_hybrid_response(uuid,uuid,text,uuid),
 uhi_private.delete_hybrid_response(uuid,uuid,text,uuid) to service_role;
commit;
