-- Synthetic staged QA only after UHI_009I8 bridge and UHI_LOCAL_QA_FIXTURE.
-- No real billing events or customers.
begin;
do $bridge_qa$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
 o text:='vc_pro_monthly_'||gen_random_uuid()::text;
 future_o text:='vc_pro_monthly_'||gen_random_uuid()::text;
 r1 uuid:=gen_random_uuid(); r2 uuid:=gen_random_uuid(); r3 uuid:=gen_random_uuid();
 s timestamptz:=date_trunc('milliseconds',clock_timestamp())-interval '1 day'+interval '123 microseconds';
 e timestamptz:=s+interval '30 days'; lease timestamptz:=clock_timestamp()+interval '3 minutes';
 rev text:=repeat('a',64); bh text:=repeat('b',64); h text:=repeat('c',64);
begin
 insert into auth.users(id,email,email_confirmed_at,is_anonymous)
 values(a,a::text||'@example.invalid',s,false),(b,b::text||'@example.invalid',s,false);
 update uhi_private.commercial_lifecycle_config set enabled=true where singleton;
 update uhi_private.company_budget set enabled=true,funded_cap=1000000 where singleton;
 insert into uhi_private.ai_paid_terms(order_id,actor,plan,starts_at,ends_at,credits,policy_revision)
 values(o,a,'PRO',s,e,100,rev),(future_o,a,'PRO',e,e+interval '30 days',100,rev);
 if uhi_private.activate_paid_term(a,o,'PRO',s,e,rev)<>'denied' then
  raise exception 'missing billing proof accepted'; end if;
 insert into public.vc_billing_orders(order_id,user_id,plan_code,billing_cycle,status,price_currency,
  price_usd_cents,pay_currency,pay_amount,provider_payment_id,completed_at,paid_period_from,paid_period_until)
 values(o,a,'PRO','monthly','finished','usd',4900,'usdttrc20','49','101',s,s,e),
 (future_o,a,'PRO','monthly','finished','usd',4900,'usdttrc20','49','102',s,e,e+interval '30 days');
 insert into public.vc_billing_memberships(user_id,plan_code,billing_cycle,status,active_from,active_until,source_order_id)
 values(a,'PRO','monthly','active',s,e+interval '30 days',future_o);
 if uhi_private.activate_paid_term(a,o,'PRO',s,e,rev)<>'denied' then
  raise exception 'missing settlement event accepted'; end if;
 insert into public.vc_billing_events(order_id,provider_payment_id,state,payload_sha256)
 values(o,'101','finished',repeat('1',64)),(future_o,'102','finished',repeat('2',64));
 -- Verified duplicate finished events have independent digests in the actual schema.
 insert into public.vc_billing_events(order_id,provider_payment_id,state,payload_sha256)
 select o,'101','finished',md5(i::text)||md5(i::text) from generate_series(1,6) i;
 if uhi_private.activate_paid_term(a,future_o,'PRO',e,e+interval '30 days',rev)<>'denied'
 then raise exception 'future renewal activated early'; end if;
 if uhi_private.activate_paid_term(a,o,'PRO',date_trunc('milliseconds',s),date_trunc('milliseconds',e),rev)<>'activated_new'
 then raise exception 'current term not activated with future renewal pointer'; end if;
 if uhi_private.activate_paid_term(a,o,'PRO',s,e,rev)<>'replay_active'
 then raise exception 'duplicate credit issuance'; end if;
 if uhi_private.current_paid_term(a)->>'order_id' is distinct from o
 then raise exception 'wrong term'; end if;
 if uhi_private.revoke_paid_term(a,o)<>'denied' then raise exception 'unverified refund accepted'; end if;
 begin
  perform uhi_private.authorize_dispatch_bound(a,r3,h,bh,10,10000,true,lease,o,repeat('d',64));
  raise exception 'expected wrong revision denial';
 exception when raise_exception then
  if sqlerrm<>'PAID_TERM_UNAVAILABLE' then raise; end if;
 end;
 begin
  perform uhi_private.authorize_dispatch_bound(a,r3,h,bh,10,10000,true,lease,future_o,rev);
  raise exception 'expected future order denial';
 exception when raise_exception then
  if sqlerrm<>'PAID_TERM_UNAVAILABLE' then raise; end if;
 end;
 if uhi_private.authorize_dispatch_bound(a,r1,h,bh,10,10000,true,lease,o,rev)<>'ready_new'
 then raise exception 'reserve 1'; end if;
 if not uhi_private.grant_export_permission(a,r1,h,bh,lease) then raise exception 'grant 1'; end if;
 if not uhi_private.claim_dispatch(a,r1,h,bh) then raise exception 'claim 1'; end if;
 if uhi_private.authorize_dispatch_bound(a,r2,h,bh,10,10000,true,lease,o,rev)<>'ready_new'
 then raise exception 'reserve 2'; end if;
 if not uhi_private.grant_export_permission(a,r2,h,bh,lease) then raise exception 'grant 2'; end if;
 -- Simulated verified merchant commit, before the AI refund reconciler runs.
 update public.vc_billing_orders set status='refunded' where order_id=o;
 insert into public.vc_billing_events(order_id,provider_payment_id,state,payload_sha256)
 values(o,'101','refunded',repeat('3',64));
 if uhi_private.claim_dispatch(a,r2,h,bh) then raise exception 'claim after billing refund'; end if;
 if uhi_private.revoke_paid_term(b,o)<>'denied' then raise exception 'wrong owner refund'; end if;
 if uhi_private.revoke_paid_term(a,o)<>'revoked_new' then raise exception 'refund reconcile'; end if;
 if uhi_private.revoke_paid_term(a,o)<>'replay_revoked' then raise exception 'refund replay'; end if;
 if uhi_private.cancel_ready_dispatch(a,r2,h)<>'cancelled_new' then raise exception 'release'; end if;
 if uhi_private.record_dispatch(a,r1,h,'gen-bridge-qa',2,2000,rev)<>'settled_new'
 then raise exception 'claimed receipt after refund'; end if;
 if (public.uhi_credit_balance(a)->>'available')::int<>0
 or (public.uhi_credit_balance(a)->>'held')::int<>0
 or not exists(select 1 from uhi_private.lots where actor=a and source_key='paid:'||o and available=98 and revoked_at is not null)
 then raise exception 'credit conservation'; end if;
 if uhi_private.current_paid_term(a) is not null then raise exception 'revoked term retained'; end if;
 if has_function_privilege('service_role','uhi_private.authorize_dispatch(uuid,uuid,text,text,bigint,bigint,boolean,timestamptz)','EXECUTE')
 or has_function_privilege('authenticated','uhi_private.authorize_dispatch_bound(uuid,uuid,text,text,bigint,bigint,boolean,timestamptz,text,text)','EXECUTE')
 or not has_function_privilege('service_role','uhi_private.authorize_dispatch_bound(uuid,uuid,text,text,bigint,bigint,boolean,timestamptz,text,text)','EXECUTE')
 then raise exception 'reservation privilege regression'; end if;
end $bridge_qa$;
rollback;
