-- HELIX QA / authenticated owner risk DRAFT UPSERT + timestamp v11.
-- Simulates the exact browser ON CONFLICT path under real PostgreSQL RLS.
-- Synthetic verified users and settings MUST fully roll back.
BEGIN;
INSERT INTO auth.users(id,email,aud,role,email_confirmed_at) VALUES
 ('90000000-0000-4000-8000-000000000151',
  'helix-upsert-qa-owner@invalid.example','authenticated','authenticated',clock_timestamp()),
 ('90000000-0000-4000-8000-000000000152',
  'helix-upsert-qa-other@invalid.example','authenticated','authenticated',clock_timestamp());
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000151',true);
INSERT INTO public.vc_helix_paper_risk_drafts(
 owner_user_id,protocol_version,mode,risk_per_trade_pct,daily_stop_pct,
 gross_exposure_pct,symbols,direction,status,server_enforced,last_edited_at)
VALUES('90000000-0000-4000-8000-000000000151',1,
 'BALANCED',0.08,0.7,7,ARRAY['BTC','ETH']::text[],'LONG_ONLY',
 'DRAFT',false,'2099-01-01T00:00:00Z'::timestamptz)
ON CONFLICT(owner_user_id) DO UPDATE SET
 mode=EXCLUDED.mode,risk_per_trade_pct=EXCLUDED.risk_per_trade_pct,
 daily_stop_pct=EXCLUDED.daily_stop_pct,
 gross_exposure_pct=EXCLUDED.gross_exposure_pct,
 symbols=EXCLUDED.symbols,direction=EXCLUDED.direction,
 last_edited_at=EXCLUDED.last_edited_at;

INSERT INTO public.vc_helix_paper_risk_drafts(
 owner_user_id,protocol_version,mode,risk_per_trade_pct,daily_stop_pct,
 gross_exposure_pct,symbols,direction,status,server_enforced,last_edited_at)
VALUES('90000000-0000-4000-8000-000000000151',1,
 'DYNAMIC',0.2,1.2,20,ARRAY['BTC','SOL']::text[],'BOTH',
 'DRAFT',false,'2099-01-01T00:00:00Z'::timestamptz)
ON CONFLICT(owner_user_id) DO UPDATE SET
 mode=EXCLUDED.mode,risk_per_trade_pct=EXCLUDED.risk_per_trade_pct,
 daily_stop_pct=EXCLUDED.daily_stop_pct,
 gross_exposure_pct=EXCLUDED.gross_exposure_pct,
 symbols=EXCLUDED.symbols,direction=EXCLUDED.direction,
 last_edited_at=EXCLUDED.last_edited_at;
DO $owner$
DECLARE rejected boolean:=false;captured timestamptz;
BEGIN
  IF (SELECT count(*) FROM public.vc_helix_paper_risk_drafts)<>1
     OR (SELECT mode FROM public.vc_helix_paper_risk_drafts)<>'DYNAMIC'
     OR (SELECT risk_per_trade_pct FROM public.vc_helix_paper_risk_drafts)<>0.2
     OR (SELECT direction FROM public.vc_helix_paper_risk_drafts)<>'BOTH'
  THEN RAISE EXCEPTION 'HELIX_QA_AUTH_OWNER_UPSERT_MISMATCH';END IF;
  SELECT last_edited_at INTO captured FROM public.vc_helix_paper_risk_drafts;
  IF captured>clock_timestamp() OR captured<clock_timestamp()-interval '2 minutes'
  THEN RAISE EXCEPTION 'HELIX_QA_AUTH_USER_FORGED_TIMESTAMP';END IF;

  BEGIN
    INSERT INTO public.vc_helix_paper_risk_drafts(
       owner_user_id,mode,risk_per_trade_pct,daily_stop_pct,gross_exposure_pct)
    VALUES('90000000-0000-4000-8000-000000000152','BALANCED',0.1,1,12)
    ON CONFLICT(owner_user_id) DO UPDATE SET mode=EXCLUDED.mode;
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN
    rejected:=true;
  END;
  IF NOT rejected THEN
    RAISE EXCEPTION 'HELIX_QA_AUTH_CROSS_OWNER_UPSERT_ACCEPTED';END IF;
END $owner$;
SELECT set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000152',true);
DO $other$
BEGIN
  IF (SELECT count(*) FROM public.vc_helix_paper_risk_drafts)<>0
  THEN RAISE EXCEPTION 'HELIX_QA_AUTH_OWNER_UPSERT_LEAKED';END IF;
END $other$;
RESET ROLE;
ROLLBACK;
