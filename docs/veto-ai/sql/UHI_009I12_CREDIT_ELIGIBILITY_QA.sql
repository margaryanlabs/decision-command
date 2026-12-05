-- Staged synthetic QA after 009I12, rollback all fixtures.
begin;
do $credit_qa$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
 o text:='vc_pro_monthly_'||gen_random_uuid()::text;
 s timestamptz:=clock_timestamp()-interval '1 day';
 e timestamptz:=s+interval '30 days';
 lease timestamptz:=clock_timestamp()+interval '3 minutes';
 rev text:=repeat('a',64); h text:=repeat('b',64); bh text:=repeat('c',64);
 free_r uuid:=gen_random_uuid(); paid_r uuid:=gen_random_uuid(); deny_r uuid:=gen_random_uuid();
 promo uuid; welcome uuid; pack uuid; refund_lot uuid; orphan uuid; monthly uuid;
begin
 insert into auth.users(id,email,email_confirmed_at,is_anonymous)
 values(a,a::text||'@example.invalid',s,false),(b,b::text||'@example.invalid',s,false);
 update uhi_private.commercial_lifecycle_config set enabled=true where singleton;
 update uhi_private.company_budget set enabled=true,funded_cap=1000000 where singleton;
 insert into public.vc_billing_orders(order_id,user_id,plan_code,billing_cycle,status,price_currency,
  price_usd_cents,pay_currency,pay_amount,provider_payment_id,completed_at,paid_period_from,paid_period_until)
 values(o,a,'PRO','monthly','finished','usd',4900,'usdttrc20','49','301',s,s,e);
 insert into public.vc_billing_memberships(user_id,plan_code,billing_cycle,status,active_from,active_until,source_order_id)
 values(a,'PRO','monthly','active',s,e,o);
 insert into public.vc_billing_events(order_id,provider_payment_id,state,payload_sha256)
 values(o,'301','finished',rev);
 insert into uhi_private.ai_paid_terms(order_id,actor,plan,starts_at,ends_at,credits,policy_revision)
 values(o,a,'PRO',s,e,100,rev);
 if uhi_private.activate_paid_term(a,o,'PRO',s,e,rev)<>'activated_new' then raise exception 'activation'; end if;
 select lot_id into monthly from uhi_private.ai_paid_terms where order_id=o;
 promo:=public.uhi_grant_credits(a,'qa-promo','promotional',5,null);
 welcome:=public.uhi_grant_credits(a,'welcome:v1','welcome',5,e);
 pack:=public.uhi_grant_credits(a,'qa-pack-unverified','purchased',1000,null);
 refund_lot:=public.uhi_grant_credits(a,'qa-refund-unverified','refunded',1000,null);
 orphan:=public.uhi_grant_credits(a,'qa-orphan-month','monthly',1000,e);
 perform public.uhi_grant_credits(b,'other-owner','promotional',100,null);
 if (public.uhi_credit_balance(a)->>'available')::int<>110 then raise exception 'incorrect displayed balance'; end if;
 if uhi_private.credit_lot_eligible(a,monthly,null,null,clock_timestamp())
 or uhi_private.credit_lot_eligible(a,monthly,o,repeat('d',64),clock_timestamp())
 or uhi_private.credit_lot_eligible(b,monthly,o,rev,clock_timestamp())
 or uhi_private.credit_lot_eligible(a,orphan,o,rev,clock_timestamp())
 or uhi_private.credit_lot_eligible(a,pack,o,rev,clock_timestamp())
 or uhi_private.credit_lot_eligible(a,refund_lot,o,rev,clock_timestamp())
 then raise exception 'ineligible lot accepted'; end if;
 begin
  perform uhi_private.authorize_dispatch_bound(a,deny_r,h,bh,11,11000,false,lease,null,null);
  raise exception 'expected FREE denial';
 exception when raise_exception then
  if sqlerrm<>'INSUFFICIENT_CREDITS' then raise; end if;
 end;
 if exists(select 1 from uhi_private.requests where actor=a and request_id=deny_r)
 or (public.uhi_credit_balance(a)->>'available')::int<>110 then raise exception 'partial reservation'; end if;
 if uhi_private.authorize_dispatch_bound(a,free_r,h,bh,10,10000,false,lease,null,null)<>'ready_new'
 then raise exception 'free reserve'; end if;
 if exists(select 1 from uhi_private.allocations x where x.actor=a and x.request_id=free_r and x.lot_id not in (promo,welcome))
 then raise exception 'FREE spent paid or unverified credits'; end if;
 if not uhi_private.grant_export_permission(a,free_r,h,bh,lease) then raise exception 'free consent'; end if;
 if not uhi_private.claim_dispatch(a,free_r,h,bh) then raise exception 'free claim'; end if;
 if uhi_private.record_dispatch(a,free_r,h,'gen-credit-free',10,10000,rev)<>'settled_new'
 then raise exception 'free settlement'; end if;
 if uhi_private.authorize_dispatch_bound(a,paid_r,h,bh,20,20000,true,lease,o,rev)<>'ready_new'
 then raise exception 'paid reserve'; end if;
 if not exists(select 1 from uhi_private.allocations where actor=a and request_id=paid_r and lot_id=monthly and held=20)
 or exists(select 1 from uhi_private.allocations where actor=a and request_id=paid_r and lot_id<>monthly)
 then raise exception 'wrong paid allocation'; end if;
 if not uhi_private.grant_export_permission(a,paid_r,h,bh,lease) then raise exception 'paid consent'; end if;
 -- Refund verified in billing but reconciliation has NOT yet run.
 update public.vc_billing_orders set status='refunded' where order_id=o;
 insert into public.vc_billing_events(order_id,provider_payment_id,state,payload_sha256)
 values(o,'301','refunded',repeat('d',64));
 if uhi_private.claim_dispatch(a,paid_r,h,bh) then raise exception 'paid claim after refund'; end if;
 if (public.uhi_credit_balance(a)->>'available')::int<>0 then raise exception 'refund before reconciliation displayed'; end if;
 begin
  perform uhi_private.authorize_dispatch_bound(a,deny_r,h,bh,1,1000,false,lease,null,null);
  raise exception 'expected FREE denial after refund';
 exception when raise_exception then
  if sqlerrm<>'INSUFFICIENT_CREDITS' then raise; end if;
 end;
 if uhi_private.cancel_ready_dispatch(a,paid_r,h)<>'cancelled_new' then raise exception 'safe cancellation'; end if;
 if (public.uhi_credit_balance(a)->>'available')::int<>0
 or (public.uhi_credit_balance(a)->>'held')::int<>0 then raise exception 'cancel revived refunded lot'; end if;
 if uhi_private.revoke_paid_term(a,o)<>'revoked_new' then raise exception 'refund reconciliation'; end if;
 if not exists(select 1 from uhi_private.lots where actor=a and lot_id=monthly and available=100 and revoked_at is not null)
 or not exists(select 1 from uhi_private.company_budget where singleton and spent=10000 and held=0)
 then raise exception 'ledger conservation'; end if;
 if has_function_privilege('service_role','uhi_private.reserve_eligible_credits(uuid,uuid,text,bigint,text,text)','EXECUTE')
 or has_function_privilege('service_role','uhi_private.reserve_eligible_external(uuid,uuid,text,bigint,bigint,boolean,text,text)','EXECUTE')
 or has_function_privilege('authenticated','uhi_private.authorize_dispatch_bound(uuid,uuid,text,text,bigint,bigint,boolean,timestamptz,text,text)','EXECUTE')
 then raise exception 'reservation bypass'; end if;
end $credit_qa$;
rollback;
