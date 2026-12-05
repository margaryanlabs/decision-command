-- QA only after UHI_009I4_STORAGE_PERMISSION_PROPOSED.sql.
begin;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
 other_c uuid:=gen_random_uuid(); r uuid; e timestamptz:=clock_timestamp()+interval '3 minutes';
 retention timestamptz:=clock_timestamp()+interval '1 day'; ah text:=repeat('a',64);
 bh text:=repeat('b',64); rev text:=repeat('c',64); receipt text:=repeat('d',64);
 gid text; result text; i integer; spent_before bigint;
begin
 update uhi_private.company_budget set enabled=true,funded_cap=1000000 where singleton;
 select spent into spent_before from uhi_private.company_budget where singleton;
 perform public.uhi_grant_credits(a,'storage-qa','promotional',100,null);
 for i in 1..5 loop
  r:=gen_random_uuid(); gid:='gen-storage-qa-'||i;
  if uhi_private.authorize_dispatch(a,r,ah,bh,10,10000,true,e)<>'ready_new' then raise exception 'reserve'; end if;
  if not uhi_private.grant_export_permission(a,r,ah,bh,e) then raise exception 'export grant'; end if;
  if i=2 then
   if not uhi_private.delete_hybrid_response(a,r,ah,c) then raise exception 'pre-grant revoke'; end if;
   if uhi_private.grant_storage_permission(a,r,ah,c,'ru',rev,e,retention) then raise exception 'resurrection'; end if;
  elsif i>=3 then
   if uhi_private.grant_storage_permission(b,r,ah,c,'ru',rev,e,retention)
   or uhi_private.grant_storage_permission(a,r,ah,c,'ru',rev,e,retention-interval '2 days')
   then raise exception 'invalid grant'; end if;
   if not uhi_private.grant_storage_permission(a,r,ah,c,'ru',rev,e,retention)
   or not uhi_private.grant_storage_permission(a,r,ah,c,'ru',rev,e,retention)
   then raise exception 'grant'; end if;
   if uhi_private.grant_storage_permission(a,r,ah,other_c,'ru',rev,e,retention)
   or uhi_private.grant_storage_permission(a,r,ah,c,'ru',repeat('e',64),e,retention)
   or uhi_private.delete_hybrid_response(a,r,ah,other_c)
   or uhi_private.delete_hybrid_response(b,r,ah,c)
   then raise exception 'scope bypass'; end if;
  end if;
  if not uhi_private.claim_dispatch(a,r,ah,bh) then raise exception 'claim'; end if;
  if i=3 then
   if not uhi_private.delete_hybrid_response(a,r,ah,c) then raise exception 'post-claim revoke'; end if;
  end if;
  result:=uhi_private.record_hybrid_response(a,r,ah,gid,2,2000,receipt,c,'ru','fixture');
  if i<=3 then
   if result<>'response_unavailable' or public.uhi_recover_saved_response(a,c,r) is not null
   then raise exception 'unapproved response stored'; end if;
  else
   if result<>'settled_new' or public.uhi_recover_saved_response(a,c,r)->>'answer' is distinct from 'fixture'
   then raise exception 'saved answer'; end if;
   if public.uhi_recover_saved_response(b,c,r) is not null
   or public.uhi_recover_saved_response(a,other_c,r) is not null
   then raise exception 'foreign read'; end if;
   if i=4 then
    if not uhi_private.delete_hybrid_response(a,r,ah,c) then raise exception 'delete'; end if;
    if exists(select 1 from uhi_private.hybrid_responses where actor=a and request_id=r)
    then raise exception 'text retained'; end if;
   else
    update uhi_private.storage_permissions set granted_at=clock_timestamp()-interval '3 days',
     write_until=clock_timestamp()-interval '2 days',retain_until=clock_timestamp()-interval '1 day'
     where actor=a and request_id=r;
   end if;
   if public.uhi_recover_saved_response(a,c,r) is not null
   or uhi_private.read_hybrid_response(a,r,ah,c) is not null then raise exception 'deleted/expired read'; end if;
   if uhi_private.record_hybrid_response(a,r,ah,gid,2,2000,receipt,c,'ru','fixture')<>'response_unavailable'
   then raise exception 'replay resurrected response'; end if;
  end if;
 end loop;
 if not exists(select 1 from uhi_private.hybrid_responses where actor=a and request_id=r)
 then raise exception 'expiry fixture absent'; end if;
 if uhi_private.purge_expired_hybrid_responses(1)<>1 then raise exception 'retention purge'; end if;
 if uhi_private.purge_expired_hybrid_responses(1)<>0 then raise exception 'retention purge replay'; end if;
 if exists(select 1 from uhi_private.hybrid_responses where actor=a and request_id=r)
 then raise exception 'retention purge left text'; end if;
 if not exists(select 1 from uhi_private.storage_permissions where actor=a and request_id=r and revoked_at is not null)
 then raise exception 'purge tombstone missing'; end if;
 if uhi_private.record_hybrid_response(a,r,ah,gid,2,2000,receipt,c,'ru','fixture')<>'response_unavailable'
 then raise exception 'purge replay'; end if;
 begin
  perform uhi_private.purge_expired_hybrid_responses(101);
  raise exception 'invalid purge limit accepted';
 exception when raise_exception then
  if sqlerrm<>'INVALID_PURGE_LIMIT' then raise; end if;
 end;
 if has_function_privilege('authenticated','uhi_private.purge_expired_hybrid_responses(integer)','EXECUTE')
 or not has_function_privilege('service_role','uhi_private.purge_expired_hybrid_responses(integer)','EXECUTE')
 then raise exception 'purge privilege'; end if;
 if (public.uhi_credit_balance(a)->>'available')::int<>90
 or (public.uhi_credit_balance(a)->>'held')::int<>0 then raise exception 'wallet conservation'; end if;
 if not exists(select 1 from uhi_private.company_budget where singleton and spent=spent_before+10000)
 then raise exception 'company conservation'; end if;
 if has_function_privilege('authenticated','public.uhi_recover_saved_response(uuid,uuid,uuid)','EXECUTE')
 or has_function_privilege('anon','uhi_private.grant_storage_permission(uuid,uuid,text,uuid,text,text,timestamptz,timestamptz)','EXECUTE')
 or has_table_privilege('service_role','uhi_private.storage_permissions','INSERT')
 then raise exception 'role bypass'; end if;
end $$;
rollback;
