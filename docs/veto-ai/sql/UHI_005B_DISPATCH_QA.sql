-- QA only: apply proposed 004A, 004B and 005B on isolated DB first.
begin;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); r uuid:=gen_random_uuid();
 r2 uuid:=gen_random_uuid(); expiry timestamptz:=clock_timestamp()+interval '2 minutes';
begin
 perform public.uhi_grant_credits(a,'qa','promotional',100,null);
 perform public.uhi_grant_credits(b,'qa','promotional',100,null);
 update uhi_private.company_budget set enabled=true,funded_cap=100000 where singleton;
 if uhi_private.authorize_dispatch(a,r,repeat('a',64),repeat('b',64),20,20000,true,expiry)<>'ready_new' then raise exception 'authorization'; end if;
 if uhi_private.bind_generation(a,r,repeat('a',64),'gen-qa-one') then raise exception 'bind before claim'; end if;
 if uhi_private.claim_dispatch(a,r,repeat('a',64),repeat('c',64)) then raise exception 'body conflict'; end if;
 if not uhi_private.claim_dispatch(a,r,repeat('a',64),repeat('b',64)) then raise exception 'claim'; end if;
 if uhi_private.claim_dispatch(a,r,repeat('a',64),repeat('b',64)) then raise exception 'claim replay'; end if;
 if uhi_private.cancel_ready_dispatch(a,r,repeat('a',64))<>'RECONCILIATION_REQUIRED' then raise exception 'unsafe release'; end if;
 if uhi_private.bind_generation(a,r,repeat('c',64),'gen-qa-one') then raise exception 'bind auth mismatch'; end if;
 if not uhi_private.bind_generation(a,r,repeat('a',64),'gen-qa-one') then raise exception 'bind'; end if;
 if not uhi_private.bind_generation(a,r,repeat('a',64),'gen-qa-one') then raise exception 'bind replay'; end if;
 if uhi_private.bind_generation(a,r,repeat('a',64),'gen-other') then raise exception 'bind conflict'; end if;
 perform uhi_private.mark_uncertain(a,r,repeat('a',64),'gen-qa-one');
 if uhi_private.bind_generation(a,r,repeat('a',64),'gen-qa-one') then raise exception 'bind uncertain'; end if;
 if uhi_private.record_dispatch(a,r,repeat('a',64),'gen-qa-one',10,10000,repeat('d',64))<>'settled_new' then raise exception 'settle'; end if;
 if uhi_private.record_dispatch(a,r,repeat('a',64),'gen-qa-one',10,10000,repeat('d',64))<>'replay_settled' then raise exception 'settle replay'; end if;
 perform uhi_private.authorize_dispatch(b,r2,repeat('e',64),repeat('f',64),20,20000,true,expiry);
 if uhi_private.cancel_ready_dispatch(b,r2,repeat('e',64))<>'cancelled_new' then raise exception 'cancel'; end if;
 if (public.uhi_credit_balance(b)->>'available')::int<>100 then raise exception 'release'; end if;
 if uhi_private.claim_dispatch(b,r2,repeat('e',64),repeat('f',64)) then raise exception 'cancel claim'; end if;
 r2:=gen_random_uuid();
 perform uhi_private.authorize_dispatch(b,r2,repeat('e',64),repeat('f',64),20,20000,true,expiry);
 if not uhi_private.claim_dispatch(b,r2,repeat('e',64),repeat('f',64)) then raise exception 'second claim'; end if;
 if uhi_private.bind_generation(b,r2,repeat('e',64),'gen-qa-one') then raise exception 'foreign generation reuse'; end if;
end $$;
rollback;
