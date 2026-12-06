-- Synthetic mode admission matrix. No provider calls or live configuration.
begin;
do $qa$
declare v_plan text; v_mode text; a uuid; o text; r uuid;
 s timestamptz:=statement_timestamp()-interval '1 day'; e timestamptz:=s+interval '30 days';
 rev text:=repeat('a',64); h text:=repeat('b',64); bh text:=repeat('c',64);
 ep text; lease timestamptz; paid boolean; term_rev text; expected boolean;
 payment text; sku integer; test_count integer:=0;
begin
 update uhi_private.company_budget set enabled=true,funded_cap=1000000 where singleton;
 update uhi_private.commercial_lifecycle_config set enabled=true where singleton;
 foreach v_mode in array array['pulse','core','apex','sigma'] loop
  ep:=md5(v_mode)||md5(v_mode);
  insert into uhi_private.endpoint_attestations(revision,model_id,provider_slug,provider_name,mode,
   quality_evidence_sha256,privacy_evidence_sha256,streaming,prompt_price_per_million,
   completion_price_per_million,max_output,valid_from,valid_until)
  values(ep,'qa/'||v_mode,'qa','QA',v_mode,h,bh,false,1,2,128,s,e);
 end loop;
 foreach v_plan in array array['FREE','PLUS','PRO'] loop
  a:=gen_random_uuid(); paid:=v_plan<>'FREE';
  o:=null; term_rev:=null;
  insert into auth.users(id,email,email_confirmed_at,is_anonymous)
   values(a,a::text||'@example.invalid',s,false);
  if paid then
   o:='vc_'||lower(v_plan)||'_monthly_'||gen_random_uuid()::text;
   term_rev:=rev;
   payment:=case v_plan when 'PLUS' then '993201' else '993202' end;
   sku:=case v_plan when 'PLUS' then 1900 else 4900 end;
   insert into public.vc_billing_orders(order_id,user_id,plan_code,billing_cycle,status,price_currency,
    price_usd_cents,pay_currency,pay_amount,provider_payment_id,completed_at,paid_period_from,paid_period_until)
   values(o,a,v_plan,'monthly','finished','usd',sku,'usdttrc20',case v_plan when 'PLUS' then '19' else '49' end,payment,s,s,e);
   insert into public.vc_billing_memberships(user_id,plan_code,billing_cycle,status,active_from,active_until,source_order_id)
   values(a,v_plan,'monthly','active',s,e,o);
   insert into public.vc_billing_events(order_id,provider_payment_id,state,payload_sha256)
   values(o,payment,'finished',rev);
   insert into uhi_private.ai_paid_terms(order_id,actor,plan,starts_at,ends_at,credits,policy_revision)
   values(o,a,v_plan,s,e,100,rev);
   if uhi_private.activate_paid_term(a,o,v_plan,s,e,rev)<>'activated_new' then raise exception 'PAID_SETUP'; end if;
  else
   insert into uhi_private.free_activations(actor,approved_at,active_until) values(a,s,e);
   perform public.uhi_grant_credits(a,'qa-mode-promo','promotional',100,null);
  end if;
  foreach v_mode in array array['pulse','core','apex','sigma'] loop
   r:=gen_random_uuid(); ep:=md5(v_mode)||md5(v_mode); lease:=clock_timestamp()+interval '3 minutes';
   expected:=case v_plan when 'FREE' then v_mode in ('pulse','core')
    when 'PLUS' then v_mode in ('pulse','core','apex') else true end;
   if not uhi_private.capture_request_consent(a,r,bh,ep,10000,lease)
    then raise exception 'CONSENT_SETUP'; end if;
   if uhi_private.request_mode_allowed(a,r,bh,paid,o,term_rev,clock_timestamp()) is distinct from expected
    then raise exception 'MODE_MATRIX: % %',v_plan,v_mode; end if;
   if expected then
    if uhi_private.authorize_dispatch_bound(a,r,h,bh,10,10000,paid,lease,o,term_rev)<>'ready_new'
     then raise exception 'RESERVE_ALLOWED_MODE'; end if;
    if not uhi_private.grant_export_permission(a,r,h,bh,lease) then raise exception 'EXPORT_SETUP'; end if;
    if v_plan='FREE' and v_mode='core' then
     -- Deliberate privileged fixture tampering only: simulate a changed
     -- endpoint mode. The claim must recheck rather than trust reservation.
     update uhi_private.endpoint_attestations set mode='sigma' where revision=ep;
     if uhi_private.claim_dispatch(a,r,h,bh) then raise exception 'MODE_CLAIM_BYPASS'; end if;
     update uhi_private.endpoint_attestations set mode='core' where revision=ep;
    end if;
    if uhi_private.cancel_ready_dispatch(a,r,h)<>'cancelled_new' then raise exception 'CANCEL'; end if;
   else
    begin
     perform uhi_private.authorize_dispatch_bound(a,r,h,bh,10,10000,paid,lease,o,term_rev);
     raise exception 'EXPECTED_MODE_DENIAL';
    exception when raise_exception then
     if sqlerrm<>'MODE_ENTITLEMENT_REQUIRED' then raise; end if;
    end;
    if exists(select 1 from uhi_private.requests where actor=a and request_id=r)
    or exists(select 1 from uhi_private.cost_holds where actor=a and request_id=r)
     then raise exception 'MODE_DENIAL_PARTIAL_RESERVATION'; end if;
   end if;
   test_count:=test_count+1;
  end loop;
 end loop;
 if test_count<>12 or not exists(select 1 from uhi_private.company_budget where singleton and held=0 and spent=0)
 then raise exception 'MATRIX_OR_BUDGET_INTEGRITY'; end if;
 if has_function_privilege('service_role','uhi_private.request_mode_allowed(uuid,uuid,text,boolean,text,text,timestamptz)','EXECUTE')
 or has_function_privilege('authenticated','uhi_private.authorize_dispatch_bound(uuid,uuid,text,text,bigint,bigint,boolean,timestamptz,text,text)','EXECUTE')
 then raise exception 'MODE_PRIVILEGE_LEAK'; end if;
end $qa$;
rollback;
