-- PROPOSED ONLY after 009F; isolated consumer DB.
-- Service-only narrow projection. Server verifies current owner, not a client actor.
begin;
create function public.uhi_recover_saved_response(p_actor uuid,p_conversation uuid,p_request uuid)
 returns jsonb language sql stable security definer set search_path='' as $$
 select pg_catalog.jsonb_build_object('locale',r.locale,'answer',r.answer)
 from uhi_private.hybrid_responses r
 join uhi_private.dispatches d on d.actor=r.actor and d.request_id=r.request_id
 where r.actor=p_actor and r.conversation_id=p_conversation and r.request_id=p_request
 and d.state='settled' and d.receipt_sha256 is not null
$$;
revoke all on function public.uhi_recover_saved_response(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.uhi_recover_saved_response(uuid,uuid,uuid) to service_role;
commit;
