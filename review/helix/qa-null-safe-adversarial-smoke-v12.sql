-- HELIX QA / V12 null-safe adversarial malformed JSON protocol test.
-- Rolls back all accounts, ticks, operator actions and corrupt test data.
BEGIN;
INSERT INTO auth.users(id,email,aud,role,email_confirmed_at)
VALUES('90000000-0000-4000-8000-000000000121',
 'helix-nullsafe-qa@invalid.example','authenticated','authenticated',clock_timestamp());
INSERT INTO public.vc_helix_paper_runs(id,owner_user_id,symbol,status,state_jsonb)
VALUES('a0000000-0000-4000-8000-000000000121',
 '90000000-0000-4000-8000-000000000121','BTC','RUNNING',
 pg_catalog.jsonb_set('{"runId":"a0000000-0000-4000-8000-000000000121","ownerId":"90000000-0000-4000-8000-000000000121","symbol":"BTC","source":"BINANCE_USDM_CAPTURED_BOOK","status":"RUNNING","sequence":0,"lastTickAt":0,"lastFundingAt":0,"lastEntryEvidenceAt":0,"open":null,"initialUsd":10000,"balanceUsd":10000,"dayStartEquityUsd":10000,"highWaterUsd":10000,"dayUtc":20780}'::jsonb,'{dayUtc}',pg_catalog.to_jsonb(pg_catalog.floor(extract(epoch FROM pg_catalog.clock_timestamp())/86400)::bigint)));
DO $check$
DECLARE
  rid uuid:='a0000000-0000-4000-8000-000000000121';
  observed timestamptz:=date_trunc('milliseconds',clock_timestamp())+interval '2 milliseconds';
  before jsonb;
  after jsonb;
  journal jsonb;
  result jsonb;
BEGIN
  SELECT state_jsonb INTO before FROM public.vc_helix_paper_runs WHERE id=rid;
  after:=pg_catalog.jsonb_set(
    pg_catalog.jsonb_set(before,'{sequence}','1'::jsonb),
    '{lastTickAt}',to_jsonb((extract(epoch FROM observed)*1000)::bigint));
  journal:=pg_catalog.jsonb_build_object(
    'mode','FORWARD_PAPER_ONLY','protocol','HELIX_PAPER_V1','action','WAIT',
    'modeledFill',null,'decision',
       pg_catalog.jsonb_build_object('id','decision_qa_chain_001','state','WAIT'));

  BEGIN
    PERFORM public.vc_helix_paper_commit(
      rid,0,observed,observed-interval '1 milliseconds',
      after, journal-'mode',repeat('a',64));
    RAISE EXCEPTION 'V12_NULL_MODE_UNEXPECTEDLY_ACCEPTED';
  EXCEPTION WHEN others THEN
    IF SQLERRM NOT LIKE '%UNAUTHORIZED_HELIX_PROTOCOL%' AND
       SQLERRM NOT LIKE '%HELIX_QA_TICK_PROTOCOL_NULL_OR_MISMATCH%'
      THEN RAISE EXCEPTION 'V12_NULL_MODE_FAILS_CLOSED_WRONG_REASON: %',SQLERRM; END IF;
  END;

  BEGIN
    PERFORM public.vc_helix_paper_commit(
      rid,0,observed,observed-interval '1 milliseconds',
      after, journal-'protocol',repeat('a',64));
    RAISE EXCEPTION 'V12_NULL_PROTOCOL_UNEXPECTEDLY_ACCEPTED';
  EXCEPTION WHEN others THEN
    IF SQLERRM NOT LIKE '%UNAUTHORIZED_HELIX_PROTOCOL%' AND
       SQLERRM NOT LIKE '%HELIX_QA_TICK_PROTOCOL_NULL_OR_MISMATCH%'
      THEN RAISE EXCEPTION 'V12_NULL_PROTOCOL_FAILS_CLOSED_WRONG_REASON: %',SQLERRM; END IF;
  END;

  BEGIN
    PERFORM public.vc_helix_paper_commit(
      rid,0,observed,observed-interval '1 milliseconds',
      after, journal-'action',repeat('a',64));
    RAISE EXCEPTION 'V12_NULL_ACTION_UNEXPECTEDLY_ACCEPTED';
  EXCEPTION WHEN others THEN
    IF SQLERRM NOT LIKE '%INVALID_HELIX_PAPER_ACTION%' AND
       SQLERRM NOT LIKE '%HELIX_QA_TICK_ACTION_REQUIRED%'
      THEN RAISE EXCEPTION 'V12_NULL_ACTION_FAILS_CLOSED_WRONG_REASON: %',SQLERRM; END IF;
  END;

  BEGIN
    PERFORM public.vc_helix_paper_commit(
      rid,0,observed,observed-interval '1 milliseconds',
      after-'status', journal,repeat('a',64));
    RAISE EXCEPTION 'V12_NULL_STATUS_UNEXPECTEDLY_ACCEPTED';
  EXCEPTION WHEN others THEN
    IF SQLERRM NOT LIKE '%HELIX_STATE_TRANSITION_INVALID%' AND
       SQLERRM NOT LIKE '%HELIX_QA_TICK_STATE_IDENTITY_OR_SEQUENCE_INVALID%'
      THEN RAISE EXCEPTION 'V12_NULL_STATUS_FAILS_CLOSED_WRONG_REASON: %',SQLERRM; END IF;
  END;

  BEGIN
    PERFORM public.vc_helix_paper_commit(
      rid,0,observed,observed-interval '1 milliseconds',
      after-'sequence', journal,repeat('a',64));
    RAISE EXCEPTION 'V12_NULL_SEQUENCE_UNEXPECTEDLY_ACCEPTED';
  EXCEPTION WHEN others THEN
    IF SQLERRM NOT LIKE '%HELIX_STATE_TRANSITION_INVALID%' AND
       SQLERRM NOT LIKE '%HELIX_QA_TICK_STATE_IDENTITY_OR_SEQUENCE_INVALID%'
      THEN RAISE EXCEPTION 'V12_NULL_SEQUENCE_FAILS_CLOSED_WRONG_REASON: %',SQLERRM; END IF;
  END;

  BEGIN
    PERFORM public.vc_helix_paper_commit(
      rid,0,observed,observed-interval '1 milliseconds',
      after-'lastTickAt', journal,repeat('a',64));
    RAISE EXCEPTION 'V12_NULL_LAST_TICK_UNEXPECTEDLY_ACCEPTED';
  EXCEPTION WHEN others THEN
    IF SQLERRM NOT LIKE '%HELIX_STATE_TRANSITION_INVALID%' AND
       SQLERRM NOT LIKE '%HELIX_QA_TICK_STATE_IDENTITY_OR_SEQUENCE_INVALID%'
      THEN RAISE EXCEPTION 'V12_NULL_LAST_TICK_FAILS_CLOSED_WRONG_REASON: %',SQLERRM; END IF;
  END;

  BEGIN
    PERFORM public.vc_helix_paper_commit(
      rid,0,observed,observed-interval '1 milliseconds',
      after-'runId', journal,repeat('a',64));
    RAISE EXCEPTION 'V12_NULL_RUN_ID_UNEXPECTEDLY_ACCEPTED';
  EXCEPTION WHEN others THEN
    IF SQLERRM NOT LIKE '%HELIX_STATE_TRANSITION_INVALID%' AND
       SQLERRM NOT LIKE '%HELIX_QA_TICK_STATE_IDENTITY_OR_SEQUENCE_INVALID%'
      THEN RAISE EXCEPTION 'V12_NULL_RUN_ID_FAILS_CLOSED_WRONG_REASON: %',SQLERRM; END IF;
  END;

  BEGIN
    PERFORM public.vc_helix_paper_commit(
      rid,0,observed,observed-interval '1 milliseconds',
      after-'ownerId', journal,repeat('a',64));
    RAISE EXCEPTION 'V12_NULL_OWNER_ID_UNEXPECTEDLY_ACCEPTED';
  EXCEPTION WHEN others THEN
    IF SQLERRM NOT LIKE '%HELIX_STATE_TRANSITION_INVALID%' AND
       SQLERRM NOT LIKE '%HELIX_QA_TICK_STATE_IDENTITY_OR_SEQUENCE_INVALID%'
      THEN RAISE EXCEPTION 'V12_NULL_OWNER_ID_FAILS_CLOSED_WRONG_REASON: %',SQLERRM; END IF;
  END;

  BEGIN
    PERFORM public.vc_helix_paper_commit(
      rid,0,observed,observed-interval '1 milliseconds',
      after-'symbol', journal,repeat('a',64));
    RAISE EXCEPTION 'V12_NULL_SYMBOL_UNEXPECTEDLY_ACCEPTED';
  EXCEPTION WHEN others THEN
    IF SQLERRM NOT LIKE '%HELIX_STATE_TRANSITION_INVALID%' AND
       SQLERRM NOT LIKE '%HELIX_QA_TICK_STATE_IDENTITY_OR_SEQUENCE_INVALID%'
      THEN RAISE EXCEPTION 'V12_NULL_SYMBOL_FAILS_CLOSED_WRONG_REASON: %',SQLERRM; END IF;
  END;

  BEGIN
    PERFORM public.vc_helix_paper_commit(
      rid,0,observed,observed-interval '1 milliseconds',
      after-'source', journal,repeat('a',64));
    RAISE EXCEPTION 'V12_NULL_SOURCE_UNEXPECTEDLY_ACCEPTED';
  EXCEPTION WHEN others THEN
    IF SQLERRM NOT LIKE '%HELIX_STATE_TRANSITION_INVALID%' AND
       SQLERRM NOT LIKE '%HELIX_QA_TICK_STATE_IDENTITY_OR_SEQUENCE_INVALID%'
      THEN RAISE EXCEPTION 'V12_NULL_SOURCE_FAILS_CLOSED_WRONG_REASON: %',SQLERRM; END IF;
  END;

  SELECT public.vc_helix_paper_commit(rid,0,observed,
    observed-interval '1 milliseconds',after,journal,repeat('a',64))
  INTO result;
  IF result->>'state'<>'RECORDED' THEN RAISE EXCEPTION 'QA_NO_WAIT_TICK'; END IF;
  SELECT public.vc_helix_paper_qa_verify_chain(rid) INTO result;
  IF result->>'state'<>'CHAIN_VERIFIED' THEN
    RAISE EXCEPTION 'QA_CLEAN_CHAIN_NOT_VERIFIED: %',result; END IF;

  -- An auditable operator intervention changes status outside ordinary
  -- MARKET receipts; prove this is NOT flagged as journal corruption.
  PERFORM pg_catalog.pg_sleep(0.025);
  SELECT public.vc_helix_paper_qa_operator_halt(
    rid,'QA verified owner-visible emergency paper halt') INTO result;
  IF result->>'state'<>'RISK_HALTED' THEN
    RAISE EXCEPTION 'QA_OPERATOR_HALT_REJECTED'; END IF;
  SELECT public.vc_helix_paper_qa_verify_chain(rid) INTO result;
  IF result->>'state'<>'CHAIN_VERIFIED' THEN
    RAISE EXCEPTION 'QA_AUDITED_HALT_MISCLASSIFIED: %',result; END IF;

  -- Check the auditor independently: an event that is self-consistently
  -- SHA-256 rehashed must still be invalid if the protocol field is missing.
  -- Rehashing protects payload consistency, not authorization.
  UPDATE public.vc_helix_paper_ticks
    SET event_jsonb=event_jsonb-'mode'
    WHERE run_id=rid AND ordinal=1;
  UPDATE public.vc_helix_paper_ticks
    SET chain_hash=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
      prev_chain_hash||':'||source_sha256||':'||ordinal::text||':'||
      captured_at::text||':'||event_jsonb::text||':'||
      state_after_jsonb::text,'UTF8')),'hex')
    WHERE run_id=rid AND ordinal=1;
  UPDATE public.vc_helix_paper_runs
    SET chain_hash=(SELECT chain_hash FROM public.vc_helix_paper_ticks
      WHERE run_id=rid AND ordinal=1) WHERE id=rid;
  SELECT public.vc_helix_paper_qa_verify_chain(rid) INTO result;
  IF result->>'state'<>'BROKEN_HASH_OR_PROTOCOL'
    THEN RAISE EXCEPTION 'V12_AUDITOR_ACCEPTED_REHASHED_NULL_PROTOCOL: %',result; END IF;

  -- Restore the valid receipt and head before testing a *different*
  -- cash-only corruption. Otherwise the first protocol failure correctly
  -- masks the later, independent financial mutation in the verifier.
  UPDATE public.vc_helix_paper_ticks
    SET event_jsonb=pg_catalog.jsonb_set(
      event_jsonb,'{mode}','"FORWARD_PAPER_ONLY"'::jsonb)
    WHERE run_id=rid AND ordinal=1;
  UPDATE public.vc_helix_paper_ticks
    SET chain_hash=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
      prev_chain_hash||':'||source_sha256||':'||ordinal::text||':'||
      captured_at::text||':'||event_jsonb::text||':'||
      state_after_jsonb::text,'UTF8')),'hex')
    WHERE run_id=rid AND ordinal=1;
  UPDATE public.vc_helix_paper_runs
    SET chain_hash=(SELECT chain_hash FROM public.vc_helix_paper_ticks
      WHERE run_id=rid AND ordinal=1) WHERE id=rid;
  SELECT public.vc_helix_paper_qa_verify_chain(rid) INTO result;
  IF result->>'state'<>'CHAIN_VERIFIED' THEN
    RAISE EXCEPTION 'V12_RESTORED_VALID_CHAIN_FAILED: %',result; END IF;

  -- Unauthorized cash mutation (without append-only tick) must be caught
  -- even if an otherwise valid halt receipt is present.
  UPDATE public.vc_helix_paper_runs SET
    state_jsonb=pg_catalog.jsonb_set(
      state_jsonb,'{balanceUsd}','20000'::jsonb)
  WHERE id=rid;
  SELECT public.vc_helix_paper_qa_verify_chain(rid) INTO result;
  IF result->>'state'<>'UNLOGGED_RUN_STATE_MUTATION' THEN
    RAISE EXCEPTION 'QA_UNAUDITED_BALANCE_TAMPER_UNDETECTED: %',result; END IF;
END $check$;
ROLLBACK;
