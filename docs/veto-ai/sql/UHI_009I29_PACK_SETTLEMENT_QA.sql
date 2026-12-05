-- Synthetic disposable QA only. No real merchant or money movement.
begin;
do $qa$
declare a uuid:='f2000000-0000-4000-8000-000000000001';
 b uuid:='f2000000-0000-4000-8000-000000000002';
 o text:='uhi_pack_1000_f2000000-0000-4000-8000-000000000003';
 early text:='uhi_pack_1000_f2000000-0000-4000-8000-000000000004';
 lot uuid; q numeric:=3990000000000000000;
 h text:=repeat('a',64); r text:=repeat('b',64);
 rev text:='uhi-pack-20261204-v1';
begin
 insert into auth.users(id,email_confirmed_at) values(a,clock_timestamp()),(b,clock_timestamp());
 insert into uhi_private.pack_orders(order_id,actor,payment_id,credits,price_cents,policy_revision,pay_currency,quote_units)
 values(o,a,'991001',1000,399,rev,'usdttrc20',q),
 (early,b,'991002',1000,399,rev,'usdttrc20',q);
 if uhi_private.apply_pack_terminal_evidence(a,o,'991001','finished',h,1000,399,rev,'usdttrc20',q,q)<>'disabled'
 then raise exception 'DEFAULT_OFF'; end if;
 update uhi_private.pack_settlement_config set enabled=true,expiry_days=30 where singleton;
 if uhi_private.apply_pack_terminal_evidence(b,o,'991001','finished',h,1000,399,rev,'usdttrc20',q,q)<>'denied'
 or uhi_private.apply_pack_terminal_evidence(a,o,'991001','finished',h,1000,399,rev,'usdttrc20',q,q-1)<>'denied'
 or uhi_private.apply_pack_terminal_evidence(a,o,'991001','finished',h,1000,400,rev,'usdttrc20',q,q)<>'denied'
 then raise exception 'BINDING_OR_UNDERPAY'; end if;
 if uhi_private.apply_pack_terminal_evidence(a,o,'991001','finished',h,1000,399,rev,'usdttrc20',q,q)<>'granted_new' then raise exception 'GRANT_NEW'; end if;
 if uhi_private.apply_pack_terminal_evidence(a,o,'991001','finished',h,1000,399,rev,'usdttrc20',q,q)<>'replay' then raise exception 'GRANT_REPLAY'; end if;
 if uhi_private.apply_pack_terminal_evidence(a,o,'991001','finished',r,1000,399,rev,'usdttrc20',q,q)<>'reconcile'
 then raise exception 'GRANT_REPLAY'; end if;
 select lot_id into lot from uhi_private.pack_grants where order_id=o;
 if lot is null or (select count(*) from uhi_private.ledger where actor=a and lot_id=lot and kind='grant')<>1
 or not exists(select 1 from uhi_private.lots where actor=a and lot_id=lot and issued=1000 and available=1000)
 or uhi_private.credit_lot_eligible(a,lot,null,null,clock_timestamp())
 then raise exception 'GRANT_INTEGRITY_OR_UNEXPECTED_ELIGIBILITY'; end if;
 update uhi_private.pack_settlement_config set enabled=false where singleton;
 if uhi_private.apply_pack_terminal_evidence(b,early,'991002','refunded',r,1000,399,rev,'usdttrc20',q,null)<>'refund_recorded' then raise exception 'REFUND_RECORD'; end if;
 if uhi_private.apply_pack_terminal_evidence(a,o,'991001','refunded',r,1000,399,rev,'usdttrc20',q,null)<>'refund_recorded' then raise exception 'REFUND_RECORD'; end if;
 if uhi_private.apply_pack_terminal_evidence(a,o,'991001','refunded',r,1000,399,rev,'usdttrc20',q,null)<>'replay'
 then raise exception 'REFUND_WHILE_DISABLED'; end if;
 update uhi_private.pack_settlement_config set enabled=true where singleton;
 if uhi_private.apply_pack_terminal_evidence(b,early,'991002','finished',h,1000,399,rev,'usdttrc20',q,q)<>'denied'
 or uhi_private.apply_pack_terminal_evidence(a,o,'991001','finished',h,1000,399,rev,'usdttrc20',q,q)<>'denied'
 then raise exception 'REFUND_REACTIVATION'; end if;
 if exists(select 1 from uhi_private.pack_grants where order_id=early)
 or not exists(select 1 from uhi_private.lots where actor=a and lot_id=lot and revoked_at is not null and issued=1000 and available=1000)
 or (select count(*) from uhi_private.ledger where actor=a and lot_id=lot and kind='grant')<>1
 then raise exception 'REFUND_LEDGER_INTEGRITY'; end if;
 if has_function_privilege('service_role','uhi_private.apply_pack_terminal_evidence(uuid,text,text,text,text,integer,integer,text,text,numeric,numeric)','EXECUTE')
 or has_table_privilege('authenticated','uhi_private.pack_terminal_events','INSERT')
 then raise exception 'PACK_PRIVILEGE_LEAK'; end if;
end $qa$;
rollback;
