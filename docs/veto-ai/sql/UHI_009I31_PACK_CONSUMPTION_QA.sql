-- Synthetic fixtures only; all writes rolled back. No provider request.
begin;
do $setup$
declare a uuid:='f3100000-0000-4000-8000-000000000001';
 o text:='vc_pro_monthly_f3100000-0000-4000-8000-000000000002';
 p text:='uhi_pack_1000_f3100000-0000-4000-8000-000000000003';
 s timestamptz:=statement_timestamp()-interval '1 day'; e timestamptz:=s+interval '30 days';
 rev text:=repeat('a',64); q numeric:=3990000000000000000;
begin
 insert into auth.users(id,email,email_confirmed_at,is_anonymous) values(a,a::text||'@example.invalid',s,false);
 update uhi_private.commercial_lifecycle_config set enabled=true where singleton;
 update uhi_private.company_budget set enabled=true,funded_cap=1000000 where singleton;
 insert into public.vc_billing_orders(order_id,user_id,plan_code,billing_cycle,status,price_currency,
  price_usd_cents,pay_currency,pay_amount,provider_payment_id,completed_at,paid_period_from,paid_period_until)
 values(o,a,'PRO','monthly','finished','usd',4900,'usdttrc20','49','993101',s,s,e);
 insert into public.vc_billing_memberships(user_id,plan_code,billing_cycle,status,active_from,active_until,source_order_id)
 values(a,'PRO','monthly','active',s,e,o);
 insert into public.vc_billing_events(order_id,provider_payment_id,state,payload_sha256)
 values(o,'993101','finished',rev);
 insert into uhi_private.ai_paid_terms(order_id,actor,plan,starts_at,ends_at,credits,policy_revision)
 values(o,a,'PRO',s,e,100,rev);
 if uhi_private.activate_paid_term(a,o,'PRO',s,e,rev)<>'activated_new' then raise exception 'TERM_ACTIVATION'; end if;
 insert into uhi_private.pack_orders(order_id,actor,payment_id,credits,price_cents,policy_revision,pay_currency,quote_units)
 values(p,a,'993102',1000,399,'uhi-pack-20261204-v1','usdttrc20',q);
 update uhi_private.pack_settlement_config set enabled=true,expiry_days=30 where singleton;
 if uhi_private.apply_pack_terminal_evidence(a,p,'993102','finished',repeat('b',64),1000,399,'uhi-pack-20261204-v1','usdttrc20',q,q)<>'granted_new'
 then raise exception 'PACK_GRANT'; end if;
 perform public.uhi_grant_credits(a,'untracked-pack','purchased',500,e);
end $setup$;

do $qa$
declare a uuid:='f3100000-0000-4000-8000-000000000001';
 b uuid:='f3100000-0000-4000-8000-000000000009';
 o text:='vc_pro_monthly_f3100000-0000-4000-8000-000000000002';
 p text:='uhi_pack_1000_f3100000-0000-4000-8000-000000000003';
 r uuid:=gen_random_uuid(); lot uuid; orphan uuid;
 rev text:=repeat('a',64); endpoint text:=repeat('c',64); bh text:=repeat('d',64);
 h text:=repeat('e',64); lease timestamptz:=clock_timestamp()+interval '3 minutes';
 q numeric:=3990000000000000000;
begin
 select lot_id into lot from uhi_private.pack_grants where order_id=p;
 select lot_id into orphan from uhi_private.lots where actor=a and source_key='untracked-pack';
 if lot is null or orphan is null then raise exception 'FIXTURE_MISSING'; end if;
 if uhi_private.credit_lot_eligible(a,lot,o,rev,clock_timestamp())
 or (public.uhi_credit_balance(a)->>'available')::bigint is distinct from 100
 then raise exception 'DEFAULT_OFF'; end if;
 perform uhi_private.set_pack_spend_policy(true,false);
 if uhi_private.credit_lot_eligible(a,lot,o,rev,clock_timestamp()) then raise exception 'PLAN_SWITCH_BYPASS'; end if;
 perform uhi_private.set_pack_spend_policy(false,true);
 if not uhi_private.credit_lot_eligible(a,lot,o,rev,clock_timestamp())
 or uhi_private.credit_lot_eligible(a,lot,null,null,clock_timestamp())
 or uhi_private.credit_lot_eligible(a,lot,o,repeat('f',64),clock_timestamp())
 or uhi_private.credit_lot_eligible(b,lot,o,rev,clock_timestamp())
 or uhi_private.credit_lot_eligible(a,orphan,o,rev,clock_timestamp())
 or uhi_private.credit_lot_eligible(a,lot,o,rev,clock_timestamp()+interval '31 days')
 then raise exception 'PACK_SCOPE_OR_EXPIRY'; end if;
 if (public.uhi_credit_balance(a)->>'available')::bigint is distinct from 1100
 then raise exception 'PACK_BALANCE'; end if;
 insert into uhi_private.endpoint_attestations(revision,model_id,provider_slug,provider_name,mode,
 quality_evidence_sha256,privacy_evidence_sha256,streaming,prompt_price_per_million,
 completion_price_per_million,max_output,valid_from,valid_until)
 values(endpoint,'qa/model','qa','QA','core',h,bh,false,1,2,128,clock_timestamp()-interval '1 hour',clock_timestamp()+interval '1 hour');
 if not uhi_private.capture_request_consent(a,r,bh,endpoint,150000,lease)
 then raise exception 'CONSENT'; end if;
 if uhi_private.authorize_dispatch_bound(a,r,h,bh,150,150000,true,lease,o,rev)<>'ready_new'
 then raise exception 'PACK_RESERVATION'; end if;
 if not exists(select 1 from uhi_private.allocations where actor=a and request_id=r and lot_id=lot and held=50)
 or not exists(select 1 from uhi_private.company_budget where singleton and held=150000)
 then raise exception 'PACK_ALLOCATION_OR_BUDGET'; end if;
 if not uhi_private.grant_export_permission(a,r,h,bh,lease) then raise exception 'EXPORT'; end if;
 perform uhi_private.set_pack_spend_policy(false,false);
 if uhi_private.claim_dispatch(a,r,h,bh) then raise exception 'CLAIM_AFTER_SWITCH_OFF'; end if;
 perform uhi_private.set_pack_spend_policy(false,true);
 if uhi_private.apply_pack_terminal_evidence(a,p,'993102','refunded',repeat('f',64),1000,399,'uhi-pack-20261204-v1','usdttrc20',q,null)<>'refund_recorded'
 then raise exception 'REFUND'; end if;
 if uhi_private.claim_dispatch(a,r,h,bh) then raise exception 'CLAIM_AFTER_REFUND'; end if;
 if uhi_private.cancel_ready_dispatch(a,r,h)<>'cancelled_new' then raise exception 'CANCEL'; end if;
 if not exists(select 1 from uhi_private.lots where actor=a and lot_id=lot and revoked_at is not null and available=1000)
 or (public.uhi_credit_balance(a)->>'available')::bigint is distinct from 100
 or not exists(select 1 from uhi_private.company_budget where singleton and held=0 and spent=0)
 then raise exception 'REFUND_CONSERVATION'; end if;
 if has_function_privilege('service_role','uhi_private.set_pack_spend_policy(boolean,boolean)','EXECUTE')
 or has_function_privilege('service_role','uhi_private.pack_lot_spend_candidate(uuid,uuid,text,text,timestamptz)','EXECUTE')
 or has_table_privilege('authenticated','uhi_private.pack_spend_config','UPDATE')
 then raise exception 'PRIVILEGE_LEAK'; end if;
end $qa$;
rollback;
