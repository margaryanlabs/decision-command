-- QA ONLY after 004A/B, 005B, 009F, 009H proposals in isolated DB.
begin;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
 r uuid:=gen_random_uuid(); expiry timestamptz:=clock_timestamp()+interval '2 minutes';
begin
 if has_function_privilege('anon','public.uhi_recover_saved_response(uuid,uuid,uuid)','EXECUTE')
 or has_function_privilege('authenticated','public.uhi_recover_saved_response(uuid,uuid,uuid)','EXECUTE')
 or not has_function_privilege('service_role','public.uhi_recover_saved_response(uuid,uuid,uuid)','EXECUTE')
 then raise exception 'privilege violation'; end if;
 perform public.uhi_grant_credits(a,'qa','promotional',100,null);
 update uhi_private.company_budget set enabled=true,funded_cap=100000 where singleton;
 perform uhi_private.authorize_dispatch(a,r,repeat('a',64),repeat('b',64),20,20000,true,expiry);
 if public.uhi_recover_saved_response(a,c,r) is not null then raise exception 'premature read'; end if;
 if not uhi_private.claim_dispatch(a,r,repeat('a',64),repeat('b',64)) then raise exception 'claim'; end if;
 if uhi_private.record_hybrid_response(a,r,repeat('a',64),'gen-qa-recover',2,1001,repeat('c',64),c,'ru','response')<>'settled_new'
 then raise exception 'settlement'; end if;
 if public.uhi_recover_saved_response(a,c,r) is distinct from jsonb_build_object('locale','ru','answer','response')
 then raise exception 'projection'; end if;
 if public.uhi_recover_saved_response(b,c,r) is not null
 or public.uhi_recover_saved_response(a,b,r) is not null
 or public.uhi_recover_saved_response(a,c,b) is not null then raise exception 'scope leak'; end if;
 if not uhi_private.delete_hybrid_response(a,r,repeat('a',64),c) then raise exception 'delete'; end if;
 if public.uhi_recover_saved_response(a,c,r) is not null then raise exception 'resurrection'; end if;
 if (public.uhi_credit_balance(a)->>'available')::int<>98 then raise exception 'ledger changed'; end if;
end $$;
rollback;
