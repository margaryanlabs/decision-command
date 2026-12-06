-- QA only after 004A and 004B, as schema owner, not production.
begin;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); r uuid:=gen_random_uuid();
 r2 uuid:=gen_random_uuid(); budget uhi_private.company_budget%rowtype;
begin
 perform public.uhi_grant_credits(a,'qa','promotional',100,null);
 perform public.uhi_grant_credits(b,'qa','promotional',100,null);
 update uhi_private.company_budget set enabled=true,funded_cap=100000,protected_reserve=30000 where singleton;
 if uhi_private.reserve_external(a,r,repeat('a',64),50,50000,false)<>'held_new' then raise exception 'reserve'; end if;
 begin
  perform uhi_private.reserve_external(b,r2,repeat('b',64),30,30000,false);
  raise exception 'expected denial';
 exception when raise_exception then if sqlerrm<>'GLOBAL_BUDGET_UNAVAILABLE' then raise; end if; end;
 if uhi_private.reserve_external(b,r2,repeat('b',64),30,30000,true)<>'held_new' then raise exception 'paid reserve'; end if;
 if uhi_private.settle_external(a,r,20,20000,repeat('c',64))<>'settled_new' then raise exception 'settle'; end if;
 if uhi_private.settle_external(a,r,20,20000,repeat('c',64))<>'replay_settled' then raise exception 'replay'; end if;
 if uhi_private.settle_external(b,r2,30,35000,repeat('d',64))<>'reconciliation_required' then raise exception 'over cap'; end if;
 select * into budget from uhi_private.company_budget where singleton;
 if budget.enabled or budget.held<>0 or budget.spent<>55000 then raise exception 'budget totals'; end if;
 if (public.uhi_credit_balance(b)->>'held')::int<>30 then raise exception 'lost unresolved credit hold'; end if;
end $$;
rollback;
