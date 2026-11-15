-- HELIX / QA V10 immutable risk mandates: transaction-only proof.
-- Synthetic auth identities, provisional QA gate and run all rollback.
BEGIN;
INSERT INTO auth.users(id,email,aud,role,email_confirmed_at) VALUES
 ('90000000-0000-4000-8000-000000000111',
  'helix-snapshot-a@invalid.example','authenticated','authenticated',clock_timestamp()),
 ('90000000-0000-4000-8000-000000000112',
  'helix-snapshot-b@invalid.example','authenticated','authenticated',clock_timestamp());
INSERT INTO public.vc_helix_qa_pilot_invites(owner_user_id,operator_label,expires_at)
VALUES
 ('90000000-0000-4000-8000-000000000111',
  'QA immutable mandate operator',clock_timestamp()+interval '1 hour'),
 ('90000000-0000-4000-8000-000000000112',
  'QA missing mandate refusal',clock_timestamp()+interval '1 hour');
UPDATE public.vc_helix_qa_pilot_gate SET enabled=true WHERE id=true;
DO $check_missing$
DECLARE blocked text:='';
BEGIN
 BEGIN
  PERFORM public.vc_helix_paper_qa_pilot_start(
   '90000000-0000-4000-8000-000000000112','BTC',10000);
 EXCEPTION WHEN others THEN blocked:=SQLERRM; END;
 IF blocked NOT LIKE '%HELIX_QA_RISK_DRAFT_REQUIRED%' THEN
  RAISE EXCEPTION 'HELIX_QA_PILOT_STARTED_WITHOUT_OWNER_DRAFT: %',blocked;
 END IF;
END $check_missing$;
INSERT INTO public.vc_helix_paper_risk_drafts(
 owner_user_id,mode,risk_per_trade_pct,daily_stop_pct,
 gross_exposure_pct,symbols,direction)
VALUES('90000000-0000-4000-8000-000000000111',
 'BALANCED',0.08,0.7,7,ARRAY['BTC','ETH']::text[],'LONG_ONLY');
DO $create$
DECLARE result jsonb;rid uuid;blocked text:='';
BEGIN
  SELECT public.vc_helix_paper_qa_pilot_start(
   '90000000-0000-4000-8000-000000000111','BTC',10000) INTO result;
  IF result->>'state'<>'QA_PILOT_READY' OR
     result->>'risk_mode'<>'BALANCED' OR
     result->>'mandate_bound'<>'true' THEN
   RAISE EXCEPTION 'HELIX_QA_RISK_BIND_NOT_ACKNOWLEDGED: %',result;
  END IF;
  rid:=(result->>'run_id')::uuid;
  IF NOT EXISTS (
   SELECT 1 FROM public.vc_helix_paper_risk_snapshots
   WHERE run_id=rid AND owner_user_id='90000000-0000-4000-8000-000000000111'
    AND mode='BALANCED' AND risk_per_trade_pct=0.08
    AND daily_stop_pct=0.7 AND gross_exposure_pct=7
    AND direction='LONG_ONLY' AND symbols=ARRAY['BTC','ETH']::text[]
    AND leverage=1 AND paper_only=true AND protocol_version=1
    AND max_trades_per_day=2 AND maximum_holding_hours=48
  ) THEN RAISE EXCEPTION 'HELIX_QA_SNAPSHOT_MISSING_OR_MISMATCH'; END IF;

  -- Owners may revise future drafts, never a running bot's immutable cap.
  UPDATE public.vc_helix_paper_risk_drafts
   SET risk_per_trade_pct=0.1, daily_stop_pct=1, direction='BOTH'
   WHERE owner_user_id='90000000-0000-4000-8000-000000000111';
  UPDATE public.vc_helix_paper_risk_drafts
   SET last_edited_at='2099-01-01T00:00:00Z'::timestamptz
   WHERE owner_user_id='90000000-0000-4000-8000-000000000111';
  IF EXISTS (
    SELECT 1 FROM public.vc_helix_paper_risk_drafts
    WHERE owner_user_id='90000000-0000-4000-8000-000000000111'
      AND (last_edited_at>clock_timestamp() OR
           last_edited_at<clock_timestamp()-interval '5 minutes')
  ) THEN RAISE EXCEPTION 'HELIX_QA_USER_FORGED_RISK_EDIT_TIMESTAMP'; END IF;
  IF NOT EXISTS (
   SELECT 1 FROM public.vc_helix_paper_risk_snapshots
   WHERE run_id=rid AND risk_per_trade_pct=0.08
     AND daily_stop_pct=0.7 AND direction='LONG_ONLY'
  ) THEN RAISE EXCEPTION 'HELIX_QA_ACTIVE_SNAPSHOT_FOLLOWED_EDITABLE_DRAFT'; END IF;

  -- Repeat admission for same user must remain rejected.
  BEGIN
   PERFORM public.vc_helix_paper_qa_pilot_start(
    '90000000-0000-4000-8000-000000000111','BTC',10000);
  EXCEPTION WHEN others THEN blocked:=SQLERRM; END;
  IF blocked NOT LIKE '%HELIX_QA_PILOT_INVITE_REQUIRED%' THEN
   RAISE EXCEPTION 'HELIX_QA_DUPLICATE_PILOT_NOT_BLOCKED: %',blocked;
  END IF;
END $create$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000111',true);
DO $owner_a$
BEGIN
 IF (SELECT count(*) FROM public.vc_helix_paper_risk_snapshots)<>1
 THEN RAISE EXCEPTION 'HELIX_QA_OWNER_A_SNAPSHOT_INVISIBLE'; END IF;
END $owner_a$;
SELECT set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000112',true);
DO $owner_b$
DECLARE rejected boolean:=false;
BEGIN
 IF (SELECT count(*) FROM public.vc_helix_paper_risk_snapshots)<>0
 THEN RAISE EXCEPTION 'HELIX_QA_OWNER_B_SNAPSHOT_LEAK'; END IF;
 BEGIN
  UPDATE public.vc_helix_paper_risk_snapshots SET risk_per_trade_pct=0.25;
 EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN
  RAISE EXCEPTION 'HELIX_QA_OWNER_B_SNAPSHOT_MUTATION_ALLOWED'; END IF;
END $owner_b$;
RESET ROLE;
ROLLBACK;
