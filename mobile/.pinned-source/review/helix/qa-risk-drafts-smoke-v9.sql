-- HELIX QA V9 / owner scope, 3 preset ceilings and no server activation.
-- ALL records and temporary test identities are ROLLED BACK.
BEGIN;
INSERT INTO auth.users(id,email,aud,role,email_confirmed_at) VALUES
 ('90000000-0000-4000-8000-000000000101',
 'helix-risk-a@invalid.example','authenticated','authenticated',clock_timestamp()),
 ('90000000-0000-4000-8000-000000000102',
 'helix-risk-b@invalid.example','authenticated','authenticated',clock_timestamp());
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000101',true);
INSERT INTO public.vc_helix_paper_risk_drafts(
 owner_user_id,mode,risk_per_trade_pct,daily_stop_pct,gross_exposure_pct,
 symbols,direction)
VALUES('90000000-0000-4000-8000-000000000101',
 'CAPITAL_GUARD',0.05,0.5,5,ARRAY['BTC']::text[],'LONG_ONLY');
DO $a$
DECLARE blocked boolean:=false;
BEGIN
 IF (SELECT count(*) FROM public.vc_helix_paper_risk_drafts)<>1
 THEN RAISE EXCEPTION 'HELIX_QA_RISK_OWNER_A_READ_FAILED'; END IF;
 IF EXISTS(SELECT 1 FROM public.vc_helix_paper_risk_drafts
  WHERE server_enforced=true OR status<>'DRAFT') THEN
  RAISE EXCEPTION 'HELIX_QA_RISK_PREVIEW_BEFORE_ACTIVATION'; END IF;
 BEGIN
  INSERT INTO public.vc_helix_paper_risk_drafts(owner_user_id)
  VALUES('90000000-0000-4000-8000-000000000102');
 EXCEPTION WHEN insufficient_privilege OR check_violation THEN blocked:=true;
 END;
 IF NOT blocked THEN RAISE EXCEPTION 'HELIX_QA_CROSS_OWNER_CREATE_ALLOWED'; END IF;
 blocked:=false;
 BEGIN
  UPDATE public.vc_helix_paper_risk_drafts
   SET risk_per_trade_pct=.25 WHERE owner_user_id=
     '90000000-0000-4000-8000-000000000101';
 EXCEPTION WHEN check_violation THEN blocked:=true;
 END;
 IF NOT blocked THEN RAISE EXCEPTION 'HELIX_QA_GUARD_RISK_CAP_BYPASSED'; END IF;
 blocked:=false;
 BEGIN
  UPDATE public.vc_helix_paper_risk_drafts SET server_enforced=true
   WHERE owner_user_id='90000000-0000-4000-8000-000000000101';
 EXCEPTION WHEN check_violation THEN blocked:=true;
 END;
 IF NOT blocked THEN RAISE EXCEPTION 'HELIX_QA_OWNER_ENABLED_SERVER_RISK'; END IF;
 blocked:=false;
 BEGIN
  UPDATE public.vc_helix_paper_risk_drafts SET symbols=ARRAY['BTC','BTC']::text[]
   WHERE owner_user_id='90000000-0000-4000-8000-000000000101';
 EXCEPTION WHEN check_violation THEN blocked:=true;
 END;
 IF NOT blocked THEN RAISE EXCEPTION 'HELIX_QA_DUPLICATE_SYMBOLS_ACCEPTED'; END IF;
END $a$;
SELECT set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000102',true);
INSERT INTO public.vc_helix_paper_risk_drafts(owner_user_id,mode,risk_per_trade_pct,
  daily_stop_pct,gross_exposure_pct,symbols,direction)
VALUES('90000000-0000-4000-8000-000000000102',
 'DYNAMIC',0.20,1.2,20,ARRAY['ETH','SOL']::text[],'BOTH');
DO $b$
BEGIN
 IF (SELECT count(*) FROM public.vc_helix_paper_risk_drafts)<>1 OR
    (SELECT mode FROM public.vc_helix_paper_risk_drafts)<>'DYNAMIC'
 THEN RAISE EXCEPTION 'HELIX_QA_RISK_OWNER_B_DATA_LEAK'; END IF;
END $b$;
SELECT set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000103',true);
DO $c$
BEGIN
 IF (SELECT count(*) FROM public.vc_helix_paper_risk_drafts)<>0
 THEN RAISE EXCEPTION 'HELIX_QA_RISK_THIRD_PARTY_ACCESS'; END IF;
END $c$;
RESET ROLE;
ROLLBACK;
