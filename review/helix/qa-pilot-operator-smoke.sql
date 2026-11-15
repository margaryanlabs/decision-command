-- VETO HELIX / QA ONLY. Invited Paper pilot + operator halt.
-- The gate is toggled only inside this rolled-back transaction.
BEGIN;
INSERT INTO auth.users(id,email,aud,role,email_confirmed_at)
VALUES('90000000-0000-4000-8000-000000000051',
  'helix-pilot-test@invalid.example','authenticated','authenticated',clock_timestamp());
DO $gate_negative$
DECLARE blocked boolean:=false;
BEGIN
  BEGIN
    PERFORM public.vc_helix_paper_qa_pilot_start(
      '90000000-0000-4000-8000-000000000051','BTC',10000);
  EXCEPTION WHEN others THEN
    blocked:=SQLERRM LIKE '%HELIX_QA_PILOT_GATE_DISABLED%';
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'QA_DISABLED_PILOT_GATE_BYPASSED'; END IF;
END $gate_negative$;
INSERT INTO public.vc_helix_qa_pilot_invites(
  owner_user_id,operator_label,expires_at)
VALUES('90000000-0000-4000-8000-000000000051',
  'QA operator acceptance test',clock_timestamp()+interval '1 hour');
INSERT INTO public.vc_helix_paper_risk_drafts(owner_user_id,mode,risk_per_trade_pct,daily_stop_pct,gross_exposure_pct,symbols,direction)
VALUES('90000000-0000-4000-8000-000000000051','BALANCED',0.10,1,12,ARRAY['BTC']::text[],'BOTH');
UPDATE public.vc_helix_qa_pilot_gate SET enabled=true,updated_at=clock_timestamp()
WHERE id=true;
DO $test$
DECLARE rid uuid; outp jsonb; stopped jsonb; duplicate_rejected boolean:=false;
BEGIN
  SELECT public.vc_helix_paper_qa_pilot_start(
    '90000000-0000-4000-8000-000000000051','BTC',10000) INTO outp;
  IF outp->>'state'<>'QA_PILOT_READY' OR outp->>'paper_only'<>'true'
  THEN RAISE EXCEPTION 'QA_PILOT_CREATE_FAILED'; END IF;
  rid:=(outp->>'run_id')::uuid;
  IF NOT EXISTS (
    SELECT 1 FROM public.vc_helix_paper_runs
    WHERE id=rid AND status='RUNNING' AND owner_user_id=
      '90000000-0000-4000-8000-000000000051'
      AND sequence=0 AND state_jsonb->>'source'='BINANCE_USDM_CAPTURED_BOOK')
  THEN RAISE EXCEPTION 'QA_PILOT_RUN_IDENTITY_FAILED'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.vc_helix_qa_pilot_invites
    WHERE owner_user_id='90000000-0000-4000-8000-000000000051'
    AND status='CONSUMED' AND run_id=rid)
  THEN RAISE EXCEPTION 'QA_INVITE_NOT_CONSUMED'; END IF;
  BEGIN
    PERFORM public.vc_helix_paper_qa_pilot_start(
      '90000000-0000-4000-8000-000000000051','BTC',10000);
  EXCEPTION WHEN others THEN duplicate_rejected:=true;
  END;
  IF NOT duplicate_rejected THEN RAISE EXCEPTION 'QA_PILOT_DOUBLE_ENROLLMENT'; END IF;
  SELECT public.vc_helix_paper_qa_operator_halt(
    rid,'QA operator verified protective pause') INTO stopped;
  IF stopped->>'state'<>'RISK_HALTED' THEN RAISE EXCEPTION 'QA_HALT_FAILED'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.vc_helix_paper_runs
    WHERE id=rid AND status='RISK_HALTED'
      AND state_jsonb->>'status'='RISK_HALTED')
  THEN RAISE EXCEPTION 'QA_HALT_NOT_PERSISTED'; END IF;
  IF (SELECT count(*) FROM public.vc_helix_operator_actions
      WHERE run_id=rid AND action='PAPER_RISK_HALT')<>1
  THEN RAISE EXCEPTION 'QA_HALT_NOT_AUDITED'; END IF;
  SELECT public.vc_helix_paper_qa_operator_halt(
    rid,'QA operator verified protective pause') INTO stopped;
  IF stopped->>'state'<>'ALREADY_HALTED' THEN
    RAISE EXCEPTION 'QA_HALT_REPLAY_NOT_IDEMPOTENT'; END IF;
  IF (SELECT count(*) FROM public.vc_helix_operator_actions
      WHERE run_id=rid)<>1
  THEN RAISE EXCEPTION 'QA_HALT_REPLAY_LOG_DUPLICATE'; END IF;
END $test$;
ROLLBACK;
