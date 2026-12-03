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
-- Simulated process loss before claim, without sleeping or external calls.
do $$
declare a uuid:=gen_random_uuid(); r1 uuid:=gen_random_uuid(); r2 uuid:=gen_random_uuid();
 claimed uuid:=gen_random_uuid(); future_request uuid:=gen_random_uuid();
 expiry timestamptz:=clock_timestamp()+interval '2 minutes';
 held_before bigint; spent_before bigint;
begin
 update uhi_private.company_budget set enabled=true,funded_cap=1000000 where singleton;
 select held,spent into held_before,spent_before from uhi_private.company_budget where singleton;
 perform public.uhi_grant_credits(a,'expiry-qa','promotional',100,null);
 perform uhi_private.authorize_dispatch(a,r1,repeat('a',64),repeat('b',64),10,10000,true,expiry);
 perform uhi_private.authorize_dispatch(a,r2,repeat('a',64),repeat('b',64),10,10000,true,expiry);
 perform uhi_private.authorize_dispatch(a,claimed,repeat('a',64),repeat('b',64),10,10000,true,expiry);
 perform uhi_private.authorize_dispatch(a,future_request,repeat('a',64),repeat('b',64),10,10000,true,expiry);
 if not uhi_private.claim_dispatch(a,claimed,repeat('a',64),repeat('b',64))
 then raise exception 'expiry fixture claim'; end if;
 -- Owner-only fixture manipulation, never exposed to runtime.
 update uhi_private.dispatches set expires_at=clock_timestamp()-interval '1 second'
 where actor=a and request_id in (r1,r2,claimed);
 if uhi_private.claim_dispatch(a,r1,repeat('a',64),repeat('b',64))
 then raise exception 'expired claim'; end if;
 if uhi_private.expire_ready_dispatches(1)<>1 then raise exception 'bounded sweep'; end if;
 if (public.uhi_credit_balance(a)->>'available')::int<>70 then raise exception 'first release'; end if;
 if uhi_private.expire_ready_dispatches(100)<>1 then raise exception 'second release'; end if;
 if uhi_private.expire_ready_dispatches(100)<>0 then raise exception 'sweep replay'; end if;
 if (public.uhi_credit_balance(a)->>'available')::int<>80
 or (public.uhi_credit_balance(a)->>'held')::int<>20 then raise exception 'wallet conservation'; end if;
 if not exists(select 1 from uhi_private.company_budget where singleton and held=held_before+20000 and spent=spent_before)
 then raise exception 'company conservation'; end if;
 if (select count(*) from uhi_private.dispatches where actor=a and request_id in (r1,r2) and state='cancelled')<>2
 or not exists(select 1 from uhi_private.dispatches where actor=a and request_id=claimed and state='claimed')
 or not exists(select 1 from uhi_private.dispatches where actor=a and request_id=future_request and state='ready')
 then raise exception 'sweep state isolation'; end if;
 if uhi_private.claim_dispatch(a,r2,repeat('a',64),repeat('b',64))
 then raise exception 'swept claim'; end if;
 begin
  perform uhi_private.expire_ready_dispatches(101);
  raise exception 'invalid limit accepted';
 exception when raise_exception then
  if sqlerrm<>'INVALID_SWEEP_LIMIT' then raise; end if;
 end;
 if has_function_privilege('anon','uhi_private.expire_ready_dispatches(integer)','EXECUTE')
 or has_function_privilege('authenticated','uhi_private.expire_ready_dispatches(integer)','EXECUTE')
 or not has_function_privilege('service_role','uhi_private.expire_ready_dispatches(integer)','EXECUTE')
 then raise exception 'expiry role isolation'; end if;
end $$;
rollback;
