-- Isolated QA only; after all earlier staged QA and UHI_009I7 proposal.
-- Test auth.users fixture requires a disposable Supabase-compatible auth schema.
begin;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
 r1 uuid:=gen_random_uuid(); r2 uuid:=gen_random_uuid(); r3 uuid:=gen_random_uuid();
 t timestamptz:=clock_timestamp(); s timestamptz:=t-interval '1 day';
 e timestamptz:=t+interval '29 days'; lease timestamptz:=t+interval '3 minutes';
 rev text:=repeat('a',64); bh text:=repeat('b',64);
begin
 insert into auth.users(id,email,email_confirmed_at,is_anonymous)
 values(a,a::text||'@example.invalid',s,false),(b,b::text||'@example.invalid',s,false);
 insert into uhi_private.ai_paid_terms(order_id,actor,plan,starts_at,ends_at,credits,policy_revision)
 values('qa-paid-1',a,'PRO',s,e,100,rev),
 ('qa-overlap',a,'PRO',s,e,100,rev),
 ('qa-future',a,'PRO',e,e+interval '30 days',100,rev),
 ('qa-revoked-before',b,'PLUS',s,e,50,rev);
 if uhi_private.activate_paid_term(a,'qa-paid-1','PRO',s,e,rev)<>'disabled'
 then raise exception 'default off'; end if;
 update uhi_private.commercial_lifecycle_config set enabled=true where singleton;
 update uhi_private.company_budget set enabled=true,funded_cap=1000000 where singleton;
 if uhi_private.activate_paid_term(b,'qa-paid-1','PRO',s,e,rev)<>'denied'
 or uhi_private.activate_paid_term(a,'qa-paid-1','PLUS',s,e,rev)<>'denied'
 or uhi_private.activate_paid_term(a,'qa-paid-1','PRO',s,e,repeat('d',64))<>'denied'
 or uhi_private.activate_paid_term(a,'qa-future','PRO',e,e+interval '30 days',rev)<>'denied'
 then raise exception 'invalid activation'; end if;
 if uhi_private.activate_paid_term(a,'qa-paid-1','PRO',s,e,rev)<>'activated_new'
 then raise exception 'activation'; end if;
 if uhi_private.activate_paid_term(a,'qa-paid-1','PRO',s,e,rev)<>'replay_active'
 then raise exception 'activation replay'; end if;
 if (public.uhi_credit_balance(a)->>'available')::int<>100
 or uhi_private.current_paid_term(a)->>'order_id' is distinct from 'qa-paid-1'
 then raise exception 'term projection'; end if;
 if uhi_private.activate_paid_term(a,'qa-overlap','PRO',s,e,rev)<>'overlap'
 then raise exception 'overlapping term'; end if;
 if uhi_private.authorize_dispatch(a,r1,rev,bh,10,10000,true,lease)<>'ready_new'
 then raise exception 'reserve 1'; end if;
 if not uhi_private.grant_export_permission(a,r1,rev,bh,lease) then raise exception 'grant 1'; end if;
 if not uhi_private.claim_dispatch(a,r1,rev,bh) then raise exception 'claim 1'; end if;
 if uhi_private.authorize_dispatch(a,r2,rev,bh,10,10000,true,lease)<>'ready_new'
 then raise exception 'reserve 2'; end if;
 if not uhi_private.grant_export_permission(a,r2,rev,bh,lease) then raise exception 'grant 2'; end if;
 if uhi_private.revoke_paid_term(b,'qa-paid-1')<>'denied' then raise exception 'foreign revoke'; end if;
 if uhi_private.revoke_paid_term(a,'qa-paid-1')<>'revoked_new' then raise exception 'refund revoke'; end if;
 if uhi_private.revoke_paid_term(a,'qa-paid-1')<>'replay_revoked' then raise exception 'refund replay'; end if;
 if uhi_private.current_paid_term(a) is not null
 or uhi_private.activate_paid_term(a,'qa-paid-1','PRO',s,e,rev)<>'denied'
 or uhi_private.claim_dispatch(a,r2,rev,bh)
 then raise exception 'revoked access'; end if;
 if uhi_private.cancel_ready_dispatch(a,r2,rev)<>'cancelled_new' then raise exception 'release ready'; end if;
 if uhi_private.record_dispatch(a,r1,rev,'gen-paid-qa',2,2000,repeat('c',64))<>'settled_new'
 then raise exception 'settle claimed after refund'; end if;
 if (public.uhi_credit_balance(a)->>'available')::int<>0
 or (public.uhi_credit_balance(a)->>'held')::int<>0
 or not exists(select 1 from uhi_private.lots where actor=a and source_key='paid:qa-paid-1' and available=98 and revoked_at is not null)
 then raise exception 'revoked credits or ledger conservation'; end if;
 begin
  perform uhi_private.authorize_dispatch(a,r3,rev,bh,1,1000,true,lease);
  raise exception 'expected denial';
 exception when raise_exception then if sqlerrm<>'INSUFFICIENT_CREDITS' then raise; end if; end;
 if uhi_private.revoke_paid_term(b,'qa-revoked-before')<>'revoked_new' then raise exception 'preactivation refund'; end if;
 if uhi_private.activate_paid_term(b,'qa-revoked-before','PLUS',s,e,rev)<>'denied'
 then raise exception 'revoked term resurrected'; end if;
 if uhi_private.revoke_paid_term(b,'qa-refund-before-approval')<>'revoked_new'
 then raise exception 'refund tombstone before approval'; end if;
 if uhi_private.revoke_paid_term(a,'qa-refund-before-approval')<>'denied'
 then raise exception 'tombstone owner mismatch'; end if;
 if uhi_private.revoke_paid_term(b,'qa-refund-before-approval')<>'replay_revoked'
 then raise exception 'tombstone replay'; end if;
 insert into uhi_private.ai_paid_terms(order_id,actor,plan,starts_at,ends_at,credits,policy_revision)
 values('qa-refund-before-approval',b,'PLUS',s,e,50,rev);
 if uhi_private.activate_paid_term(b,'qa-refund-before-approval','PLUS',s,e,rev)<>'denied'
 then raise exception 'late approval resurrected refunded order'; end if;
 if has_table_privilege('service_role','uhi_private.ai_paid_terms','INSERT')
 or has_function_privilege('authenticated','uhi_private.activate_paid_term(uuid,text,text,timestamptz,timestamptz,text)','EXECUTE')
 or has_function_privilege('service_role','public.uhi_grant_credits(uuid,text,text,bigint,timestamptz)','EXECUTE')
 then raise exception 'role bypass'; end if;
end $$;
rollback;
