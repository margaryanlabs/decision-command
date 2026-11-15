-- HELIX QA v4 — no new Paper entries without explicit operator admission,
-- but protective monitoring must survive a disabled enrollment gate.
-- Synthetic transient row used only inside a rolled-back QA transaction.
BEGIN;
INSERT INTO auth.users(id,email,aud,role,email_confirmed_at)
VALUES('90000000-0000-4000-8000-000000000061',
  'helix-gate-qa@invalid.example','authenticated','authenticated',clock_timestamp());
INSERT INTO public.vc_helix_paper_runs(
  id,owner_user_id,symbol,status,state_jsonb)
VALUES('a0000000-0000-4000-8000-000000000061',
  '90000000-0000-4000-8000-000000000061','BTC','RUNNING',
  pg_catalog.jsonb_set('{"runId":"a0000000-0000-4000-8000-000000000061","ownerId":"90000000-0000-4000-8000-000000000061","symbol":"BTC","source":"BINANCE_USDM_CAPTURED_BOOK","status":"RUNNING","sequence":0,"lastTickAt":0,"lastFundingAt":0,"lastEntryEvidenceAt":0,"open":null,"initialUsd":10000,"balanceUsd":10000,"dayStartEquityUsd":10000,"highWaterUsd":10000,"dayUtc":20780}'::jsonb,'{dayUtc}',pg_catalog.to_jsonb(pg_catalog.floor(pg_catalog.extract(epoch FROM pg_catalog.clock_timestamp())/86400)::bigint)));
INSERT INTO public.vc_helix_qa_pilot_invites(
  owner_user_id,operator_label,expires_at,status,consumed_at,run_id)
VALUES('90000000-0000-4000-8000-000000000061',
  'QA admission circuit proof',clock_timestamp()+interval '1 hour',
  'CONSUMED',clock_timestamp(),'a0000000-0000-4000-8000-000000000061');

INSERT INTO public.vc_helix_paper_risk_snapshots(
 run_id,owner_user_id,mode,risk_per_trade_pct,daily_stop_pct,
 gross_exposure_pct,symbols,direction,source_draft_edited_at,
 peak_drawdown_pct,max_trades_per_day,maximum_holding_hours,
 maximum_spread_bps,minimum_book_depth_usd)
VALUES('a0000000-0000-4000-8000-000000000061','90000000-0000-4000-8000-000000000061','BALANCED',0.1,1,12,
 ARRAY['BTC']::text[],'BOTH',clock_timestamp(),4,2,48,9,200000);
DO $guard$
DECLARE
  rid uuid:='a0000000-0000-4000-8000-000000000061';
  now_ms timestamptz:=date_trunc('milliseconds',clock_timestamp());
  s jsonb;
  proposed jsonb;
  receipt jsonb;
  caught text:='';
BEGIN
  SELECT state_jsonb INTO s FROM public.vc_helix_paper_runs WHERE id=rid;
  IF (SELECT enabled FROM public.vc_helix_qa_pilot_gate WHERE id=true)
  THEN RAISE EXCEPTION 'QA_OPERATOR_GATE_SHOULD_BE_DISABLED'; END IF;
  IF jsonb_array_length(public.vc_helix_paper_worker_list())<>0
  THEN RAISE EXCEPTION 'QA_DISABLED_GATE_LEAKED_UNOPENED_RUN'; END IF;
  proposed:=jsonb_set(jsonb_set(s,'{sequence}','1'::jsonb),
    '{lastTickAt}',to_jsonb((extract(epoch FROM now_ms)*1000)::bigint));
  receipt:=jsonb_build_object('mode','FORWARD_PAPER_ONLY',
    'protocol','HELIX_PAPER_V1','action','OPEN',
    'decision',jsonb_build_object('id','helix_test_entry_001','state','CANDIDATE_LONG'),
    'modeledFill',jsonb_build_object('kind','OPEN','decisionId','helix_test_entry_001'));
  BEGIN
    PERFORM public.vc_helix_paper_commit(rid,0,now_ms,now_ms-interval '1 second',
      proposed,receipt,repeat('b',64));
  EXCEPTION WHEN others THEN caught:=SQLERRM;
  END;
  IF caught NOT LIKE '%HELIX_QA_ADMISSION_DISABLED%' THEN
    RAISE EXCEPTION 'QA_DISABLED_OPEN_NOT_BLOCKED: %',caught;
  END IF;
  IF EXISTS(SELECT 1 FROM public.vc_helix_paper_ticks WHERE run_id=rid)
  THEN RAISE EXCEPTION 'QA_FORBIDDEN_OPEN_CREATED_A_RECEIPT'; END IF;
END $guard$;

UPDATE public.vc_helix_qa_pilot_gate SET enabled=true WHERE id=true;
DO $enabled$
BEGIN
  IF jsonb_array_length(public.vc_helix_paper_worker_list())<>1
  THEN RAISE EXCEPTION 'QA_APPROVED_ACTIVE_RUN_MISSING'; END IF;
END $enabled$;

UPDATE public.vc_helix_qa_pilot_gate SET enabled=false WHERE id=true;
UPDATE public.vc_helix_paper_runs
  SET state_jsonb=jsonb_set(state_jsonb,'{open}',
    '{"decisionId":"helix_test_open_001","side":"LONG","openedAt":1800000000000,"entry":100,"quantity":2,"stop":95,"entryFeeUsd":0.14,"fundingUsd":0}'::jsonb)
  WHERE id='a0000000-0000-4000-8000-000000000061';
DO $protective$
DECLARE rid uuid:='a0000000-0000-4000-8000-000000000061';
BEGIN
  IF jsonb_array_length(public.vc_helix_paper_worker_list())<>1
  THEN RAISE EXCEPTION 'QA_DISABLED_GATE_ABANDONED_OPEN_POSITION'; END IF;
  PERFORM public.vc_helix_paper_qa_operator_halt(
    rid,'QA test: protect a paused synthetic Paper position');
  IF jsonb_array_length(public.vc_helix_paper_worker_list())<>1
  THEN RAISE EXCEPTION 'QA_RISK_HALTED_OPEN_POSITION_LOST'; END IF;
END $protective$;
UPDATE public.vc_helix_paper_runs
  SET state_jsonb=jsonb_set(state_jsonb,'{open}','null'::jsonb)
  WHERE id='a0000000-0000-4000-8000-000000000061';
DO $flat$
BEGIN
  IF jsonb_array_length(public.vc_helix_paper_worker_list())<>0
  THEN RAISE EXCEPTION 'QA_DISABLED_GATE_REOPENED_AFTER_POSITION_FLAT'; END IF;
END $flat$;
ROLLBACK;
