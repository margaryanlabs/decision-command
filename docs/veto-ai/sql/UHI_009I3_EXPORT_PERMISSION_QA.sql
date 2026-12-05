-- QA only, after UHI_009I3_EXPORT_PERMISSION_PROPOSED.sql.
-- Run earlier dispatch/response QA before the new claim gate; update their fixtures
-- with a consent grant for any subsequent full integration run.
begin;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); r uuid:=gen_random_uuid();
 r2 uuid:=gen_random_uuid(); r3 uuid:=gen_random_uuid(); r4 uuid:=gen_random_uuid();
 e timestamptz:=clock_timestamp()+interval '2 minutes';
 ah text:=repeat('a',64); bh text:=repeat('b',64);
begin
 perform public.uhi_grant_credits(a,'consent-qa','promotional',100,null);
 update uhi_private.company_budget set enabled=true,funded_cap=1000000 where singleton;
 perform uhi_private.authorize_dispatch(a,r,ah,bh,10,10000,true,e);
 if uhi_private.claim_dispatch(a,r,ah,bh) then raise exception 'claim without consent'; end if;
 if uhi_private.grant_export_permission(b,r,ah,bh,e)
 or uhi_private.grant_export_permission(a,r,ah,repeat('c',64),e)
 or uhi_private.grant_export_permission(a,r,ah,bh,e+interval '1 second')
 then raise exception 'foreign scope, body or expiry accepted'; end if;
 if not uhi_private.grant_export_permission(a,r,ah,bh,e) then raise exception 'grant'; end if;
 if not uhi_private.grant_export_permission(a,r,ah,bh,e) then raise exception 'grant replay'; end if;
 if uhi_private.grant_export_permission(a,r,ah,bh,e-interval '1 second') then raise exception 'changed grant'; end if;
 if uhi_private.revoke_export_permission(b,r,ah) then raise exception 'foreign revoke'; end if;
 if not uhi_private.revoke_export_permission(a,r,ah) then raise exception 'revoke'; end if;
 if uhi_private.grant_export_permission(a,r,ah,bh,e) or uhi_private.claim_dispatch(a,r,ah,bh)
 then raise exception 'revoked grant resurrected'; end if;
 if uhi_private.cancel_ready_dispatch(a,r,ah)<>'cancelled_new' then raise exception 'safe release'; end if;

 perform uhi_private.authorize_dispatch(a,r2,ah,bh,10,10000,true,e);
 if not uhi_private.revoke_export_permission(a,r2,ah) then raise exception 'pre-grant revoke'; end if;
 if uhi_private.grant_export_permission(a,r2,ah,bh,e) or uhi_private.claim_dispatch(a,r2,ah,bh)
 then raise exception 'tombstone bypass'; end if;

 perform uhi_private.authorize_dispatch(a,r3,ah,bh,10,10000,true,e);
 if not uhi_private.grant_export_permission(a,r3,ah,bh,e) then raise exception 'third grant'; end if;
 if not uhi_private.claim_dispatch(a,r3,ah,bh) then raise exception 'valid claim'; end if;
 if uhi_private.claim_dispatch(a,r3,ah,bh) then raise exception 'duplicate claim'; end if;
 if not uhi_private.revoke_export_permission(a,r3,ah) then raise exception 'post-claim revoke'; end if;
 if uhi_private.cancel_ready_dispatch(a,r3,ah)<>'RECONCILIATION_REQUIRED'
 then raise exception 'claimed cost released'; end if;

 perform uhi_private.authorize_dispatch(a,r4,ah,bh,10,10000,true,e);
 if not uhi_private.grant_export_permission(a,r4,ah,bh,e) then raise exception 'fourth grant'; end if;
 update uhi_private.export_permissions set expires_at=clock_timestamp()-interval '1 second'
 where actor=a and request_id=r4;
 if uhi_private.claim_dispatch(a,r4,ah,bh) then raise exception 'expired consent accepted'; end if;
 if (public.uhi_credit_balance(a)->>'held')::int<>30 then raise exception 'wallet conservation'; end if;
 if has_function_privilege('anon','uhi_private.grant_export_permission(uuid,uuid,text,text,timestamptz)','EXECUTE')
 or has_function_privilege('authenticated','uhi_private.revoke_export_permission(uuid,uuid,text)','EXECUTE')
 or has_table_privilege('service_role','uhi_private.export_permissions','INSERT')
 or not has_function_privilege('service_role','uhi_private.grant_export_permission(uuid,uuid,text,text,timestamptz)','EXECUTE')
 then raise exception 'role isolation'; end if;
end $$;
rollback;
