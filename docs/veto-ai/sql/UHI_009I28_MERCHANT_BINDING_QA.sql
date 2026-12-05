-- Disposable synthetic QA only. All fixture mutations rolled back.
begin;
do $qa$
declare
 a uuid:='f1000000-0000-4000-8000-000000000001';
 b uuid:='f1000000-0000-4000-8000-000000000002';
 oid text:='uhi_pack_1000_f1000000-0000-4000-8000-000000000003';
 oid2 text:='uhi_pack_1000_f1000000-0000-4000-8000-000000000004';
 oid3 text:='uhi_pack_1000_f1000000-0000-4000-8000-000000000005';
 cid text:='vc_pro_monthly_f1000000-0000-4000-8000-000000000006';
begin
 insert into auth.users(id,email_confirmed_at) values(a,clock_timestamp()),(b,clock_timestamp());
 insert into public.vc_billing_orders(order_id,user_id,plan_code,billing_cycle,status,
  price_currency,price_usd_cents,provider,provider_payment_id)
 values(cid,a,'PRO','monthly','waiting','usd',4900,'NOWPAYMENTS','990001');
 if not exists(select 1 from uhi_private.merchant_payment_bindings
  where payment_id='990001' and product='CHARTS' and order_id=cid and actor=a)
 then raise exception 'CHARTS_BINDING_MISSING'; end if;
 perform uhi_private.bind_merchant_payment('990001','CHARTS',cid,a);

 -- Charts first -> pack collision. Exception must leave no pack order.
 begin
  insert into uhi_private.pack_orders(order_id,actor,payment_id,credits,price_cents,
   policy_revision,pay_currency,quote_units)
  values(oid,a,'990001',1000,399,'uhi-pack-20261204-v1','usdttrc20',3990000000000000000);
  raise exception 'EXPECTED_BINDING_CONFLICT';
 exception when raise_exception then
  if sqlerrm<>'MERCHANT_BINDING_CONFLICT' then raise; end if;
 end;
 if exists(select 1 from uhi_private.pack_orders where order_id=oid)
 then raise exception 'PARTIAL_PACK_WRITE'; end if;

 insert into uhi_private.pack_orders(order_id,actor,payment_id,credits,price_cents,
  policy_revision,pay_currency,quote_units)
 values(oid,a,'990002',1000,399,'uhi-pack-20261204-v1','usdttrc20',3990000000000000000);
 if not exists(select 1 from uhi_private.merchant_payment_bindings
  where payment_id='990002' and product='UHI_PACK' and order_id=oid and actor=a)
 then raise exception 'PACK_BINDING_MISSING'; end if;

 -- Pack first -> Charts collision.
 begin
  insert into public.vc_billing_orders(order_id,user_id,plan_code,billing_cycle,status,
   price_currency,price_usd_cents,provider,provider_payment_id)
  values(cid||'-other',b,'PRO','monthly','waiting','usd',4900,'NOWPAYMENTS','990002');
  raise exception 'EXPECTED_BINDING_CONFLICT';
 exception when raise_exception then
  if sqlerrm<>'MERCHANT_BINDING_CONFLICT' then raise; end if;
 end;
 begin
  perform uhi_private.bind_merchant_payment('990002','UHI_PACK',oid,b);
  raise exception 'EXPECTED_OWNER_CONFLICT';
 exception when raise_exception then
  if sqlerrm<>'MERCHANT_BINDING_CONFLICT' then raise; end if;
 end;
 begin
  perform uhi_private.bind_merchant_payment('990003','UHI_PACK',oid,a);
  raise exception 'EXPECTED_ORDER_CONFLICT';
 exception when raise_exception then
  if sqlerrm<>'MERCHANT_BINDING_CONFLICT' then raise; end if;
 end;

 -- Failed row constraint must also roll back the trigger's binding insert.
 begin
  insert into uhi_private.pack_orders(order_id,actor,payment_id,credits,price_cents,
   policy_revision,pay_currency,quote_units)
  values(oid2,a,'990004',1000,400,'uhi-pack-20261204-v1','usdttrc20',399);
  raise exception 'EXPECTED_PRICE_REJECTION';
 exception when check_violation then null;
 end;
 begin
  insert into uhi_private.pack_orders(order_id,actor,payment_id,credits,price_cents,
   policy_revision,pay_currency,quote_units)
  values(oid3,a,'990005',1000,399,'uhi-pack-20261204-v1','usdttrc20',399.5);
  raise exception 'EXPECTED_FRACTION_REJECTION';
 exception when check_violation then null;
 end;
 if exists(select 1 from uhi_private.merchant_payment_bindings where payment_id in ('990003','990004','990005'))
 then raise exception 'ORPHAN_BINDING'; end if;

 -- Bound identity and quote cannot be changed; status-only Charts update allowed.
 update public.vc_billing_orders set status='confirmed' where order_id=cid;
 begin
  update public.vc_billing_orders set provider_payment_id='990006' where order_id=cid;
  raise exception 'EXPECTED_IMMUTABLE_CHARTS';
 exception when raise_exception then
  if sqlerrm<>'IMMUTABLE_CHARTS_PAYMENT_BINDING' then raise; end if;
 end;
 begin
  update uhi_private.pack_orders set quote_units=400 where order_id=oid;
  raise exception 'EXPECTED_IMMUTABLE_PACK';
 exception when raise_exception then
  if sqlerrm<>'IMMUTABLE_PACK_QUOTE' then raise; end if;
 end;
 begin
  delete from uhi_private.pack_orders where order_id=oid;
  raise exception 'EXPECTED_IMMUTABLE_PACK';
 exception when raise_exception then
  if sqlerrm<>'IMMUTABLE_PACK_QUOTE' then raise; end if;
 end;

 if has_table_privilege('authenticated','uhi_private.pack_orders','INSERT')
 or has_table_privilege('service_role','uhi_private.merchant_payment_bindings','INSERT')
 or has_function_privilege('service_role','uhi_private.bind_merchant_payment(text,text,text,uuid)','EXECUTE')
 then raise exception 'MERCHANT_BINDING_PRIVILEGE_LEAK'; end if;
 if exists(select 1 from uhi_private.lots where actor in (a,b))
 then raise exception 'UNEXPECTED_CREDIT_GRANT'; end if;
end $qa$;
rollback;
