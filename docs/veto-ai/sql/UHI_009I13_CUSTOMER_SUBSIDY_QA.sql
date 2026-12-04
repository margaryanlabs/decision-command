-- Synthetic local staged QA only. All test data rolls back.
begin;
do $subsidy_qa$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
 now_at timestamptz:=clock_timestamp(); e timestamptz:=now_at+interval '3 minutes';
 r uuid:=gen_random_uuid(); h text:=repeat('a',64); bh text:=repeat('b',64);
 g uhi_private.subsidy_grants%rowtype; w uhi_private.subsidy_grants%rowtype;
begin
 insert into auth.users(id,email,email_confirmed_at,is_anonymous)
 values(a,a::text||'@example.invalid',now_at-interval '1 day',false),
 (b,b::text||'@example.invalid',now_at-interval '1 day',false),
 (c,c::text||'@example.invalid',null,false);
 insert into uhi_private.free_activations(actor,active_until)
 values(a,now_at+interval '60 days'),(c,now_at+interval '60 days');
 if uhi_private.grant_customer_subsidy(a,'free_monthly')<>'disabled'
 then raise exception 'default enabled'; end if;
 update uhi_private.company_budget set enabled=true,funded_cap=1000000,
  protected_reserve=200000,welcome_cap=100000 where singleton;
 update uhi_private.subsidy_config set enabled=true,cumulative_cap=150000 where singleton;
 if uhi_private.grant_customer_subsidy(b,'welcome')<>'denied'
 or uhi_private.grant_customer_subsidy(c,'free_monthly')<>'denied'
 or uhi_private.grant_customer_subsidy(a,'purchased')<>'denied'
 then raise exception 'unapproved issuance'; end if;
 if uhi_private.grant_customer_subsidy(a,'free_monthly')<>'granted_new' then raise exception 'FREE grant'; end if;
 if uhi_private.grant_customer_subsidy(a,'free_monthly')<>'replay_granted' then raise exception 'FREE replay'; end if;
 if uhi_private.grant_customer_subsidy(a,'welcome')<>'granted_new' then raise exception 'welcome grant'; end if;
 if uhi_private.grant_customer_subsidy(a,'welcome')<>'replay_granted' then raise exception 'welcome replay'; end if;
 select * into g from uhi_private.subsidy_grants where actor=a and kind='free_monthly';
 select * into w from uhi_private.subsidy_grants where actor=a and kind='welcome';
 if g.credits<>50 or w.credits<>100 or w.cost_ceiling<>100000 or g.cost_ceiling<>50000
 or g.expires_at<>(date_trunc('month',clock_timestamp() at time zone 'UTC')+interval '1 month') at time zone 'UTC'
 or w.expires_at<now_at+interval '168 hours' then raise exception 'fixed catalogue'; end if;
 if (public.uhi_credit_balance(a)->>'available')::int<>150
 or (select sum(cost_ceiling) from uhi_private.subsidy_grants)<>150000
 or (select welcome_committed from uhi_private.company_budget where singleton)<>100000
 then raise exception 'duplicate issuance or budget drift'; end if;
 if uhi_private.credit_lot_eligible(a,g.lot_id,'another-order',h,clock_timestamp())
 or not uhi_private.credit_lot_eligible(a,w.lot_id,'another-order',h,clock_timestamp())
 then raise exception 'FREE paid isolation'; end if;
 insert into uhi_private.free_activations(actor,active_until) values(b,now_at+interval '60 days');
 if uhi_private.grant_customer_subsidy(b,'free_monthly')<>'budget_unavailable'
 or uhi_private.grant_customer_subsidy(b,'welcome')<>'budget_unavailable'
 then raise exception 'subsidy ceiling bypass'; end if;
 if exists(select 1 from uhi_private.wallets where actor=b) then raise exception 'partial grant'; end if;
 if uhi_private.authorize_dispatch_bound(a,r,h,bh,10,10000,false,e,null,null)<>'ready_new'
 then raise exception 'reserve'; end if;
 if not uhi_private.grant_export_permission(a,r,h,bh,e) then raise exception 'export consent'; end if;
 update uhi_private.subsidy_config set enabled=false where singleton;
 if uhi_private.claim_dispatch(a,r,h,bh) then raise exception 'disabled subsidy claim'; end if;
 if uhi_private.cancel_ready_dispatch(a,r,h)<>'cancelled_new' then raise exception 'cancel'; end if;
 update uhi_private.subsidy_config set enabled=true where singleton;
 update uhi_private.free_activations set revoked_at=clock_timestamp() where actor=a;
 if uhi_private.grant_customer_subsidy(a,'free_monthly')<>'denied'
 or (public.uhi_credit_balance(a)->>'available')::int<>0
 or (public.uhi_credit_balance(a)->>'held')::int<>0
 then raise exception 'revoked activation'; end if;
 if has_function_privilege('service_role','uhi_private.grant_welcome(uuid,bigint,bigint,timestamptz)','EXECUTE')
 or has_function_privilege('authenticated','uhi_private.grant_customer_subsidy(uuid,text)','EXECUTE')
 or has_table_privilege('service_role','uhi_private.free_activations','INSERT')
 or has_table_privilege('service_role','uhi_private.subsidy_config','UPDATE')
 then raise exception 'privilege bypass'; end if;
end $subsidy_qa$;
rollback;
