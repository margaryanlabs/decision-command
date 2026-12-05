-- Synthetic staged QA only. All test data rolls back.
begin;
do $subsidy_qa$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); d uuid:=gen_random_uuid();
 now_at timestamptz:=statement_timestamp(); e timestamptz:=now_at+interval '3 minutes';
 r uuid:=gen_random_uuid(); r2 uuid:=gen_random_uuid();
 h text:=repeat('a',64); bh text:=repeat('b',64);
 g uhi_private.subsidy_grants%rowtype; w uhi_private.subsidy_grants%rowtype;
 o text:='vc_pro_monthly_'||gen_random_uuid()::text;
begin
 insert into auth.users(id,email,email_confirmed_at,is_anonymous)
 values(a,a::text||'@example.invalid',now_at-interval '24 hours',false),
 (b,b::text||'@example.invalid',now_at-interval '192 hours',false),
 (c,c::text||'@example.invalid',null,false),
 (d,d::text||'@example.invalid',now_at-interval '192 hours',false);
 insert into uhi_private.free_activations(actor,approved_at,active_until)
 values(a,now_at-interval '1 hour',now_at+interval '60 days'),(c,now_at-interval '1 hour',now_at+interval '60 days');
 if uhi_private.grant_customer_subsidy(a,'welcome')<>'disabled'
 then raise exception 'default enabled'; end if;
 update uhi_private.company_budget set enabled=true,funded_cap=1000000,
  protected_reserve=200000,welcome_cap=100000 where singleton;
 update uhi_private.subsidy_config set enabled=true,cumulative_cap=150000 where singleton;
 if uhi_private.grant_customer_subsidy(b,'free_monthly')<>'denied'
 or uhi_private.grant_customer_subsidy(c,'free_monthly')<>'denied'
 or uhi_private.grant_customer_subsidy(a,'purchased')<>'denied'
 then raise exception 'unapproved issuance'; end if;
 insert into uhi_private.free_activations(actor,approved_at,active_until) values(b,now_at-interval '1 hour',now_at+interval '60 days');
 if uhi_private.grant_customer_subsidy(a,'free_monthly')<>'denied'
 or uhi_private.grant_customer_subsidy(b,'welcome')<>'denied'
 then raise exception 'trial window violation'; end if;
 if uhi_private.grant_customer_subsidy(a,'welcome')<>'granted_new' then raise exception 'welcome grant'; end if;
 if uhi_private.grant_customer_subsidy(a,'welcome')<>'replay_granted' then raise exception 'welcome replay'; end if;
 if uhi_private.grant_customer_subsidy(b,'free_monthly')<>'granted_new' then raise exception 'FREE grant'; end if;
 if uhi_private.grant_customer_subsidy(b,'free_monthly')<>'replay_granted' then raise exception 'FREE replay'; end if;
 select * into g from uhi_private.subsidy_grants where actor=b and kind='free_monthly';
 select * into w from uhi_private.subsidy_grants where actor=a and kind='welcome';
 if g.credits<>50 or w.credits<>100 or w.cost_ceiling<>100000 or g.cost_ceiling<>50000
 or g.expires_at<>((date_trunc('month',clock_timestamp() at time zone 'UTC')+interval '1 month') at time zone 'UTC')
 or w.expires_at<>now_at+interval '144 hours' then raise exception 'fixed catalogue and confirmation window'; end if;
 if (public.uhi_credit_balance(a)->>'available')::int<>100
 or (public.uhi_credit_balance(b)->>'available')::int<>50
 or (select sum(cost_ceiling) from uhi_private.subsidy_grants)<>150000
 or (select welcome_committed from uhi_private.company_budget where singleton)<>100000
 then raise exception 'duplicate issuance or budget drift'; end if;
 if uhi_private.credit_lot_eligible(b,g.lot_id,'another-order',h,clock_timestamp())
 or uhi_private.credit_lot_eligible(a,w.lot_id,'another-order',h,clock_timestamp())
 then raise exception 'FREE paid isolation'; end if;
 insert into uhi_private.free_activations(actor,approved_at,active_until) values(d,now_at-interval '1 hour',now_at+interval '60 days');
 if uhi_private.grant_customer_subsidy(d,'free_monthly')<>'budget_unavailable'
 then raise exception 'subsidy ceiling bypass'; end if;
 if exists(select 1 from uhi_private.wallets where actor=d) then raise exception 'partial grant'; end if;
 if uhi_private.authorize_dispatch_bound(a,r,h,bh,10,10000,false,e,null,null)<>'ready_new'
 then raise exception 'reserve'; end if;
 if not uhi_private.grant_export_permission(a,r,h,bh,e) then raise exception 'export consent'; end if;
 update uhi_private.subsidy_config set enabled=false where singleton;
 if uhi_private.claim_dispatch(a,r,h,bh) then raise exception 'disabled subsidy claim'; end if;
 if uhi_private.cancel_ready_dispatch(a,r,h)<>'cancelled_new' then raise exception 'cancel'; end if;
 update uhi_private.subsidy_config set enabled=true where singleton;
 if uhi_private.authorize_dispatch_bound(b,r2,h,bh,10,10000,false,e,null,null)<>'ready_new'
 then raise exception 'reserve before paid'; end if;
 if not uhi_private.grant_export_permission(b,r2,h,bh,e) then raise exception 'consent before paid'; end if;
 -- Simulate current paid membership after a FREE reservation, not an AI entitlement.
 insert into public.vc_billing_orders(order_id,user_id,plan_code,billing_cycle,status,price_currency,
 price_usd_cents,pay_currency,pay_amount,provider_payment_id,completed_at,paid_period_from,paid_period_until)
 values(o,b,'PRO','monthly','finished','usd',4900,'usdttrc20','49','515',now_at,now_at,now_at+interval '30 days');
 insert into public.vc_billing_memberships(user_id,plan_code,billing_cycle,status,active_from,active_until,source_order_id)
 values(b,'PRO','monthly','active',now_at,now_at+interval '30 days',o);
 if uhi_private.claim_dispatch(b,r2,h,bh)
 or uhi_private.grant_customer_subsidy(b,'free_monthly')<>'denied'
 or (public.uhi_credit_balance(b)->>'available')::int<>0
 then raise exception 'paid membership subsidy stacking'; end if;
 if uhi_private.cancel_ready_dispatch(b,r2,h)<>'cancelled_new' then raise exception 'cancel after paid'; end if;
 update uhi_private.free_activations set revoked_at=clock_timestamp() where actor=a;
 if uhi_private.grant_customer_subsidy(a,'welcome')<>'denied'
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

-- Runtime projection regression, independent rollback transaction.
begin;
do $activation_qa$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
 t timestamptz:=statement_timestamp(); s timestamptz:=t-interval '1 day';
 e timestamptz:=s+interval '30 days'; rev text:=repeat('a',64);
 o text:='vc_pro_monthly_'||gen_random_uuid()::text;
 p jsonb; lot uuid; r uuid:=gen_random_uuid(); lease timestamptz:=t+interval '3 minutes';
begin
 insert into auth.users(id,email,email_confirmed_at,is_anonymous)
 values(a,a::text||'@example.invalid',s,false),(b,b::text||'@example.invalid',s,false);
 insert into uhi_private.free_activations(actor,approved_at,active_until)
 values(a,s,e);
 if uhi_private.read_current_ai_activation(a) is not null then raise exception 'default enabled'; end if;
 update uhi_private.company_budget set enabled=true,funded_cap=1000000 where singleton;
 update uhi_private.commercial_lifecycle_config set enabled=true where singleton;
 p:=uhi_private.read_current_ai_activation(a);
 if p->>'actor' is distinct from a::text or p->>'plan' is distinct from 'FREE'
 or p->>'source' is distinct from 'approved_ai_free' or p->>'order_id' is not null
 or p->>'policy_revision' is not null then raise exception 'FREE projection'; end if;
 if uhi_private.read_current_ai_activation(b) is not null then raise exception 'unapproved owner'; end if;
 lot:=public.uhi_grant_credits(b,'generic-promo','promotional',10,null);
 if uhi_private.credit_lot_eligible(b,lot,null,null,clock_timestamp()) then raise exception 'promo bypass'; end if;
 begin
  perform uhi_private.authorize_dispatch_bound(b,r,rev,rev,1,1000,false,lease,null,null);
  raise exception 'expected no approved activation';
 exception when raise_exception then if sqlerrm<>'INSUFFICIENT_CREDITS' then raise; end if; end;
 insert into public.vc_billing_orders(order_id,user_id,plan_code,billing_cycle,status,price_currency,
 price_usd_cents,pay_currency,pay_amount,provider_payment_id,completed_at,paid_period_from,paid_period_until)
 values(o,a,'PRO','monthly','finished','usd',4900,'usdttrc20','49','616',s,s,e);
 insert into public.vc_billing_memberships(user_id,plan_code,billing_cycle,status,active_from,active_until,source_order_id)
 values(a,'PRO','monthly','active',s,e,o);
 insert into public.vc_billing_events(order_id,provider_payment_id,state,payload_sha256) values(o,'616','finished',rev);
 if uhi_private.read_current_ai_activation(a) is not null then raise exception 'payment alone grants AI'; end if;
 insert into uhi_private.ai_paid_terms(order_id,actor,plan,starts_at,ends_at,credits,policy_revision)
 values(o,a,'PRO',s,e,100,rev);
 if uhi_private.activate_paid_term(a,o,'PRO',s,e,rev)<>'activated_new' then raise exception 'paid activation'; end if;
 p:=uhi_private.read_current_ai_activation(a);
 if p->>'plan' is distinct from 'PRO' or p->>'source' is distinct from 'approved_ai_monthly'
 or p->>'order_id' is distinct from o or p->>'policy_revision' is distinct from rev
 or (p->>'starts_ms')::bigint is distinct from ceil(extract(epoch from s)*1000)::bigint
 or (p->>'ends_ms')::bigint is distinct from floor(extract(epoch from e)*1000)::bigint
 then raise exception 'paid projection'; end if;
 update public.vc_billing_orders set status='refunded' where order_id=o;
 insert into public.vc_billing_events(order_id,provider_payment_id,state,payload_sha256)
 values(o,'616','refunded',repeat('b',64));
 if uhi_private.read_current_ai_activation(a) is not null then raise exception 'refund fallback'; end if;
 if has_function_privilege('authenticated','uhi_private.read_current_ai_activation(uuid)','EXECUTE')
 or has_function_privilege('anon','uhi_private.read_current_ai_activation(uuid)','EXECUTE')
 or not has_function_privilege('service_role','uhi_private.read_current_ai_activation(uuid)','EXECUTE')
 then raise exception 'projection access boundary'; end if;
end $activation_qa$;
rollback;
