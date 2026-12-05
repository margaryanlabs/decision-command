-- Run only in isolated QA DB after proposed schema; rolls back all fixture rows.
begin;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); r uuid:=gen_random_uuid();
 x uuid; y uuid; balance jsonb;
begin
 x:=public.uhi_grant_credits(a,'qa-welcome','welcome',100,now()+interval '7 days');
 y:=public.uhi_grant_credits(a,'qa-welcome','welcome',100,now()+interval '7 days');
 if x<>y then raise exception 'grant replay'; end if;
 perform public.uhi_grant_credits(b,'qa-month','monthly',50,now()+interval '1 month');
 if public.uhi_reserve_credits(a,r,repeat('a',64),80)<>'held_new' then raise exception 'reserve'; end if;
 if public.uhi_reserve_credits(a,r,repeat('a',64),80)<>'replay_held' then raise exception 'reserve replay'; end if;
 begin
  perform public.uhi_reserve_credits(a,gen_random_uuid(),repeat('a',64),21);
  raise exception 'expected failure missing';
 exception when raise_exception then
  if sqlerrm<>'INSUFFICIENT_CREDITS' then raise; end if;
 end;
 begin
  perform public.uhi_settle_credits(a,r,81,repeat('b',64));
  raise exception 'expected failure missing';
 exception when raise_exception then
  if sqlerrm<>'OVER_CAP_RECONCILIATION_REQUIRED' then raise; end if;
 end;
 if public.uhi_settle_credits(a,r,30,repeat('b',64))<>'settled_new' then raise exception 'settle'; end if;
 if public.uhi_settle_credits(a,r,30,repeat('b',64))<>'replay_settled' then raise exception 'settle replay'; end if;
 balance:=public.uhi_credit_balance(a);
 if (balance->>'available')::int<>70 or (balance->>'held')::int<>0 then raise exception 'balance'; end if;
 if (public.uhi_credit_balance(b)->>'available')::int<>50 then raise exception 'isolation'; end if;
end $$;
rollback;
