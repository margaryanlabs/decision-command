-- Synthetic local QA after 009I18. Never call a provider.
begin;
do $qa$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
 r1 uuid:=gen_random_uuid(); r2 uuid:=gen_random_uuid(); r3 uuid:=gen_random_uuid(); r4 uuid:=gen_random_uuid();
 h text:=repeat('a',64); bh text:=repeat('b',64); rev text:=repeat('c',64);
 t timestamptz:=statement_timestamp(); lease timestamptz:=t+interval '3 minutes';
begin
 insert into auth.users(id,email,email_confirmed_at,is_anonymous)
 values(a,a::text||'@example.invalid',t-interval '1 day',false),
 (b,b::text||'@example.invalid',t-interval '1 day',false);
 insert into uhi_private.free_activations(actor,approved_at,active_until)
 values(a,t-interval '1 hour',t+interval '30 days');
 update uhi_private.company_budget set enabled=true,funded_cap=1000000 where singleton;
 perform public.uhi_grant_credits(a,'qa-promo','promotional',100,null);
 insert into uhi_private.endpoint_attestations(revision,model_id,provider_slug,provider_name,mode,
 quality_evidence_sha256,privacy_evidence_sha256,streaming,prompt_price_per_million,
 completion_price_per_million,max_output,valid_from,valid_until)
 values(rev,'qa/model','qa','QA','pulse',h,bh,false,1,2,128,t-interval '1 hour',t+interval '1 hour');
 begin
  perform uhi_private.authorize_dispatch_bound(a,r1,h,bh,10,10000,false,lease,null,null);
  raise exception 'expected admission denial';
 exception when raise_exception then
  if sqlerrm<>'REQUEST_ADMISSION_REQUIRED' then raise; end if;
 end;
 if not uhi_private.capture_request_consent(a,r1,bh,rev,10000,lease)
 or not uhi_private.capture_request_consent(a,r1,bh,rev,10000,lease)
 or uhi_private.capture_request_consent(a,r1,h,rev,10000,lease)
 or uhi_private.capture_request_consent(a,r1,bh,rev,11000,lease)
 then raise exception 'capture binding/replay'; end if;
 if uhi_private.read_request_admission(a,r1,bh)->>'endpoint_revision' is distinct from rev
 or uhi_private.read_request_admission(b,r1,bh) is not null
 or uhi_private.read_request_admission(a,r1,h) is not null
 then raise exception 'projection isolation'; end if;
 if uhi_private.authorize_dispatch_bound(a,r1,h,bh,10,10000,false,lease,null,null)<>'ready_new'
 then raise exception 'reserve'; end if;
 if not uhi_private.grant_export_permission(a,r1,h,bh,lease)
 or not uhi_private.revoke_request_consent(a,r1,bh)
 then raise exception 'revoke after reserve'; end if;
 if uhi_private.read_request_admission(a,r1,bh) is not null
 or uhi_private.claim_dispatch(a,r1,h,bh)
 or uhi_private.capture_request_consent(a,r1,bh,rev,10000,lease)
 then raise exception 'consent resurrected'; end if;
 if uhi_private.cancel_ready_dispatch(a,r1,h)<>'cancelled_new' then raise exception 'cancel'; end if;
 if not uhi_private.revoke_request_consent(a,r2,bh)
 or uhi_private.capture_request_consent(a,r2,bh,rev,10000,lease)
 then raise exception 'pre-capture tombstone'; end if;
 if not uhi_private.capture_request_consent(a,r3,bh,rev,10000,lease)
 or uhi_private.authorize_dispatch_bound(a,r3,h,bh,10,10000,false,lease,null,null)<>'ready_new'
 or not uhi_private.grant_export_permission(a,r3,h,bh,lease)
 or not uhi_private.claim_dispatch(a,r3,h,bh)
 then raise exception 'valid claim'; end if;
 if not uhi_private.capture_request_consent(a,r4,bh,rev,10000,lease)
 or uhi_private.authorize_dispatch_bound(a,r4,h,bh,10,10000,false,lease,null,null)<>'ready_new'
 or not uhi_private.grant_export_permission(a,r4,h,bh,lease)
 or not uhi_private.revoke_endpoint_attestation(rev)
 then raise exception 'endpoint revoke setup'; end if;
 if uhi_private.read_request_admission(a,r4,bh) is not null or uhi_private.claim_dispatch(a,r4,h,bh)
 then raise exception 'revoked endpoint claim'; end if;
 if uhi_private.cancel_ready_dispatch(a,r4,h)<>'cancelled_new' then raise exception 'release'; end if;
 if has_function_privilege('authenticated','uhi_private.capture_request_consent(uuid,uuid,text,text,bigint,timestamptz)','EXECUTE')
 or has_function_privilege('service_role','uhi_private.revoke_endpoint_attestation(text)','EXECUTE')
 or has_table_privilege('service_role','uhi_private.endpoint_attestations','INSERT')
 then raise exception 'privilege boundary'; end if;
end $qa$;
rollback;
