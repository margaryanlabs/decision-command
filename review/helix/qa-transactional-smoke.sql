-- HELIX QA: ephemeral WAIT -> OPEN -> CLOSE -> dedup -> chain sanity
-- Execute ONLY on Charts release QA. Entire script rolls back.
-- No production DB, no permanent users, no real trades, no scheduled work.
BEGIN;
INSERT INTO auth.users(id,email,aud,role,email_confirmed_at) VALUES
 ('90000000-0000-4000-8000-000000000041',
  'helix-ephemeral-qa@invalid.example','authenticated','authenticated',clock_timestamp());
INSERT INTO public.vc_helix_paper_runs(id,owner_user_id,symbol,status,state_jsonb) VALUES
 ('a0000000-0000-4000-8000-000000000041',
  '90000000-0000-4000-8000-000000000041','BTC','RUNNING',
  pg_catalog.jsonb_set('{"runId":"a0000000-0000-4000-8000-000000000041","ownerId":"90000000-0000-4000-8000-000000000041","symbol":"BTC","source":"BINANCE_USDM_CAPTURED_BOOK","status":"RUNNING","sequence":0,"lastTickAt":0,"lastFundingAt":0,"lastEntryEvidenceAt":0,"open":null,"initialUsd":10000,"balanceUsd":10000,"dayStartEquityUsd":10000,"highWaterUsd":10000,"dayUtc":20780}'::jsonb,'{dayUtc}',pg_catalog.to_jsonb(pg_catalog.floor(extract(epoch FROM pg_catalog.clock_timestamp())/86400)::bigint)));
-- Now that v4 independently enforces invitation on OPEN, issue an
-- ephemeral consumed QA invitation and switch in this rollback-only test.
INSERT INTO public.vc_helix_qa_pilot_invites(owner_user_id,operator_label,
  expires_at,status,consumed_at,run_id)
VALUES('90000000-0000-4000-8000-000000000041',
  'Ephemeral integration fixture',clock_timestamp()+interval '1 hour',
  'CONSUMED',clock_timestamp(),
  'a0000000-0000-4000-8000-000000000041');
INSERT INTO public.vc_helix_paper_risk_snapshots(
 run_id,owner_user_id,mode,risk_per_trade_pct,daily_stop_pct,
 gross_exposure_pct,symbols,direction,source_draft_edited_at,
 peak_drawdown_pct,max_trades_per_day,maximum_holding_hours,
 maximum_spread_bps,minimum_book_depth_usd)
VALUES('a0000000-0000-4000-8000-000000000041','90000000-0000-4000-8000-000000000041','BALANCED',0.1,1,12,
 ARRAY['BTC']::text[],'LONG_ONLY',clock_timestamp(),4,2,48,9,200000);
UPDATE public.vc_helix_qa_pilot_gate SET enabled=true
  WHERE id=true;
DO $helix_verify$
DECLARE
  rid uuid:='a0000000-0000-4000-8000-000000000041';
  t0 timestamptz; t1 timestamptz; t2 timestamptz;
  state jsonb; next_state jsonb; receipt jsonb; outcome jsonb;
  entry numeric:=100.03;
  quantity numeric:=2;
  notional numeric:=200.06;
  entry_fee numeric:=200.06*0.0007;
  exit_fee numeric:=202*0.0007;
  gross numeric:=(101-100.03)*2;
  closing_cash numeric;
BEGIN
  SELECT state_jsonb INTO state FROM public.vc_helix_paper_runs WHERE id=rid;
  t0:=date_trunc('milliseconds',clock_timestamp())+interval '2 milliseconds';
  t1:=t0+interval '1 millisecond';
  t2:=t1+interval '1 millisecond';
  next_state:=jsonb_set(jsonb_set(state,'{sequence}',to_jsonb(1)),
    '{lastTickAt}',to_jsonb((extract(epoch FROM t0)*1000)::bigint));
  receipt:=jsonb_build_object('mode','FORWARD_PAPER_ONLY','protocol','HELIX_PAPER_V1',
    'action','WAIT','modeledFill',null,
    'decision',jsonb_build_object('id','helix_qa_wait_001','state','WAIT'));
  SELECT public.vc_helix_paper_commit(rid,0,t0,t0-interval '1 second',
    next_state,receipt,repeat('a',64)) INTO outcome;
  IF outcome->>'state'<>'RECORDED' THEN
    RAISE EXCEPTION 'HELIX_WAIT_NOT_RECORDED';
  END IF;
  SELECT public.vc_helix_paper_commit(rid,0,t0,t0-interval '1 second',
    next_state,receipt,repeat('a',64)) INTO outcome;
  IF outcome->>'state'<>'DUPLICATE' THEN
    RAISE EXCEPTION 'HELIX_DUPLICATE_NOT_REJECTED';
  END IF;
  -- A new semantic event MUST NOT receive a false DUPLICATE just
  -- because an attacker reuses the original source hash and capture.
  BEGIN
    PERFORM public.vc_helix_paper_commit(rid,0,t0,t0-interval '1 second',
      next_state,
      jsonb_set(receipt,'{reason}','"FORGED_WAIT_REASON"'::jsonb),
      repeat('a',64));
    RAISE EXCEPTION 'QA_CHANGED_EVENT_FALSE_DUPLICATE';
  EXCEPTION WHEN others THEN
    IF SQLERRM IS DISTINCT FROM 'HELIX_SEQUENCE_CONFLICT' THEN
      RAISE EXCEPTION 'QA_CHANGED_EVENT_NOT_REJECTED: %',SQLERRM;
    END IF;
  END;
  BEGIN
    PERFORM public.vc_helix_paper_commit(rid,0,t0,t0-interval '1 second',
      jsonb_set(next_state,'{highWaterUsd}','15000'::jsonb),
      receipt,repeat('a',64));
    RAISE EXCEPTION 'QA_CHANGED_STATE_FALSE_DUPLICATE';
  EXCEPTION WHEN others THEN
    IF SQLERRM IS DISTINCT FROM 'HELIX_SEQUENCE_CONFLICT' THEN
      RAISE EXCEPTION 'QA_CHANGED_STATE_NOT_REJECTED: %',SQLERRM;
    END IF;
  END;
  BEGIN
    PERFORM public.vc_helix_paper_commit(rid,0,t0,t0-interval '2 seconds',
      next_state,receipt,repeat('a',64));
    RAISE EXCEPTION 'QA_CHANGED_EXCHANGE_CLOCK_FALSE_DUPLICATE';
  EXCEPTION WHEN others THEN
    IF SQLERRM IS DISTINCT FROM 'HELIX_SEQUENCE_CONFLICT' THEN
      RAISE EXCEPTION 'QA_CHANGED_EXCHANGE_CLOCK_NOT_REJECTED: %',SQLERRM;
    END IF;
  END;
  state:=next_state;
  next_state:=jsonb_set(jsonb_set(jsonb_set(jsonb_set(state,
    '{sequence}',to_jsonb(2)),
    '{lastTickAt}',to_jsonb((extract(epoch FROM t1)*1000)::bigint)),
    '{lastEntryEvidenceAt}',to_jsonb((extract(epoch FROM t1)*1000)::bigint-14400000)),
    '{balanceUsd}',to_jsonb(10000-entry_fee));
  next_state:=jsonb_set(next_state,'{open}',jsonb_build_object(
    'decisionId','helix_qa_long_001','side','LONG',
    'openedAt',(extract(epoch FROM t1)*1000)::bigint,
    'entry',entry,'quantity',quantity,'stop',99,
    'entryFeeUsd',entry_fee,'fundingUsd',0));
  receipt:=jsonb_build_object('mode','FORWARD_PAPER_ONLY','protocol','HELIX_PAPER_V1',
    'action','OPEN',
    'decision',jsonb_build_object('id','helix_qa_long_001','state','CANDIDATE_LONG'),
    'modeledFill',jsonb_build_object('kind','OPEN','decisionId','helix_qa_long_001',
      'side','LONG','modeledPrice',entry,'quantity',quantity,
      'notionalUsd',notional,'feeUsd',entry_fee));
  BEGIN
    PERFORM public.vc_helix_paper_commit(
      rid,1,t1,t1-interval '1 millisecond',
      jsonb_set(next_state,'{open,stop}','90'::jsonb),
      receipt,repeat('d',64));
    RAISE EXCEPTION 'HELIX_FORGED_STOP_ACCEPTED';
  EXCEPTION WHEN others THEN
    IF SQLERRM NOT LIKE '%HELIX_MANDATE_ENTRY_RISK_EXCEEDED%'
    THEN RAISE EXCEPTION 'HELIX_PROFILE_STOP_VETO_FAILED: %',SQLERRM;
    END IF;
  END;
  -- V10 direction-only veto: the immutable snapshot is LONG_ONLY.
  BEGIN
    PERFORM public.vc_helix_paper_commit(
      rid,1,t1,t1-interval '1 millisecond',
      jsonb_set(
        jsonb_set(next_state,'{open,side}','"SHORT"'::jsonb),
        '{open,stop}','105'::jsonb),
      jsonb_set(
        jsonb_set(receipt,'{modeledFill,side}','"SHORT"'::jsonb),
        '{decision,state}','"CANDIDATE_SHORT"'::jsonb),
      repeat('e',64));
    RAISE EXCEPTION 'HELIX_WRONG_DIRECTION_ACCEPTED';
  EXCEPTION WHEN others THEN
    IF SQLERRM NOT LIKE '%HELIX_MANDATE_DIRECTION_BLOCKED%'
    THEN RAISE EXCEPTION 'HELIX_PROFILE_DIRECTION_VETO_FAILED: %',SQLERRM;
    END IF;
  END;
  SELECT public.vc_helix_paper_commit(rid,1,t1,t1-interval '1 millisecond',
    next_state,receipt,repeat('b',64)) INTO outcome;
  IF outcome->>'state'<>'RECORDED' THEN
    RAISE EXCEPTION 'HELIX_OPEN_NOT_RECORDED';
  END IF;
  state:=next_state;
  closing_cash:=10000-entry_fee+gross-exit_fee;
  next_state:=jsonb_set(jsonb_set(jsonb_set(jsonb_set(state,
    '{sequence}',to_jsonb(3)),
    '{lastTickAt}',to_jsonb((extract(epoch FROM t2)*1000)::bigint)),
    '{balanceUsd}',to_jsonb(closing_cash)),'{open}','null'::jsonb);
  next_state:=jsonb_set(next_state,'{highWaterUsd}',to_jsonb(closing_cash));
  receipt:=jsonb_build_object('mode','FORWARD_PAPER_ONLY','protocol','HELIX_PAPER_V1',
    'action','CLOSE',
    'decision',jsonb_build_object('id','helix_qa_long_001','state','WAIT'),
    'modeledFill',jsonb_build_object('kind','CLOSE','decisionId','helix_qa_long_001',
      'side','LONG','modeledPrice',101,'quantity',quantity,
      'feeUsd',exit_fee,'grossPnlUsd',gross,
      'netPnlUsd',gross-entry_fee-exit_fee));
  SELECT public.vc_helix_paper_commit(rid,2,t2,t2-interval '1 millisecond',
    next_state,receipt,repeat('c',64)) INTO outcome;
  IF outcome->>'state'<>'RECORDED' THEN
    RAISE EXCEPTION 'HELIX_CLOSE_NOT_RECORDED';
  END IF;
  IF (SELECT count(*) FROM public.vc_helix_paper_ticks WHERE run_id=rid)<>3 OR
     (SELECT sequence FROM public.vc_helix_paper_runs WHERE id=rid)<>3 OR
     (SELECT chain_hash=repeat('0',64) FROM public.vc_helix_paper_runs WHERE id=rid)
  THEN RAISE EXCEPTION 'HELIX_RECEIPT_CHAIN_FAILED'; END IF;
END $helix_verify$;
ROLLBACK;
