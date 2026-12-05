-- Isolated QA only after 004A/B, 005B and 009F. Not production.
begin;
do $$
declare a uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
 other uuid:=gen_random_uuid(); expiry timestamptz:=clock_timestamp()+interval '2 minutes';
begin
 perform public.uhi_grant_credits(a,'qa','promotional',100,null);
 update uhi_private.company_budget set enabled=true,funded_cap=100000 where singleton;
 perform uhi_private.authorize_dispatch(a,r,repeat('a',64),repeat('b',64),20,20000,true,expiry);
 if not uhi_private.claim_dispatch(a,r,repeat('a',64),repeat('b',64)) then raise exception 'claim'; end if;
 if uhi_private.record_hybrid_response(a,r,repeat('a',64),'gen-qa-response',2,1001,repeat('c',64),c,'ru','response')<>'settled_new'
 then raise exception 'record'; end if;
 if uhi_private.read_hybrid_response(a,r,repeat('a',64),c) is distinct from 'response' then raise exception 'read'; end if;
 if uhi_private.read_hybrid_response(other,r,repeat('a',64),c) is not null then raise exception 'foreign read'; end if;
 if uhi_private.read_hybrid_response(a,r,repeat('d',64),c) is not null then raise exception 'wrong auth'; end if;
 if uhi_private.record_hybrid_response(a,r,repeat('a',64),'gen-qa-response',2,1001,repeat('c',64),c,'ru','response')<>'replay_settled'
 then raise exception 'replay'; end if;
 if not uhi_private.delete_hybrid_response(a,r,repeat('a',64),c) then raise exception 'delete'; end if;
 if uhi_private.read_hybrid_response(a,r,repeat('a',64),c) is not null then raise exception 'deleted text'; end if;
 if uhi_private.record_hybrid_response(a,r,repeat('a',64),'gen-qa-response',2,1001,repeat('c',64),c,'ru','response')<>'response_unavailable'
 then raise exception 'resurrection'; end if;
 if (public.uhi_credit_balance(a)->>'available')::int<>98 then raise exception 'accounting retained'; end if;
end $$;
rollback;
