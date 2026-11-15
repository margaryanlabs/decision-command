-- HELIX QA v5 / short settlement, delayed replay, stale or forged settlement.
-- Synthetic and fully ROLLBACK ONLY; no actual user or Binance money.
BEGIN;
INSERT INTO auth.users(id,email,aud,role,email_confirmed_at)
VALUES('90000000-0000-4000-8000-000000000081',
  'helix-short-funding@invalid.example','authenticated','authenticated',clock_timestamp());
DO $setup$
DECLARE
  origin_ms bigint:=(extract(epoch FROM clock_timestamp()-interval '3 hours')*1000)::bigint;
  tick_ms bigint:=(extract(epoch FROM clock_timestamp()-interval '20 seconds')*1000)::bigint;
BEGIN
  INSERT INTO public.vc_helix_paper_runs(id,owner_user_id,symbol,status,state_jsonb)
  VALUES('a0000000-0000-4000-8000-000000000081',
   '90000000-0000-4000-8000-000000000081','BTC','PAUSED',
   jsonb_build_object('runId','a0000000-0000-4000-8000-000000000081',
    'ownerId','90000000-0000-4000-8000-000000000081',
    'symbol','BTC','source','BINANCE_USDM_CAPTURED_BOOK',
    'status','PAUSED','sequence',0,'lastTickAt',tick_ms,'lastEntryEvidenceAt',origin_ms-1000,
    'lastFundingAt',0,'initialUsd',1000,'balanceUsd',1000,'dayStartEquityUsd',1000,
    'highWaterUsd',1000,'dayUtc',floor(extract(epoch FROM clock_timestamp())/86400)::integer,
    'open',jsonb_build_object('decisionId','decision_short_qa_001','side','SHORT',
      'openedAt',origin_ms,'entry',100,'quantity',2,'stop',105,
      'entryFeeUsd',0.14,'fundingUsd',0)));
END $setup$;

DO $checks$
DECLARE
  run_uuid uuid:='a0000000-0000-4000-8000-000000000081';
  cap timestamptz:=date_trunc('milliseconds',clock_timestamp())+interval '2 milliseconds';
  t1 timestamptz:=date_trunc('milliseconds',clock_timestamp()-interval '2 hours')+interval '2 milliseconds';
  t2 timestamptz;
  id1 text;
  id2 text;
  got jsonb;
  s jsonb;
  err text:='';
BEGIN
  t2:=t1+interval '1 hour';
  id1:='helix_funding_BTC_'||(extract(epoch FROM t1)*1000)::bigint::text;
  id2:='helix_funding_BTC_'||(extract(epoch FROM t2)*1000)::bigint::text;

  SELECT public.vc_helix_paper_funding_commit(
    run_uuid,0,t1,0.0001,100,'Regular',id1,cap-interval '1 second',
    cap,repeat('a',64)) INTO got;
  IF got->>'state'<>'RECORDED' THEN RAISE EXCEPTION 'QA_SHORT_FIRST_MISSING'; END IF;
  SELECT state_jsonb INTO s FROM public.vc_helix_paper_runs WHERE id=run_uuid;
  IF abs((s->>'balanceUsd')::numeric-1000.02)>0.0000001 OR
     abs((s->'open'->>'fundingUsd')::numeric-0.02)>0.0000001
  THEN RAISE EXCEPTION 'QA_SHORT_POSITIVE_FUNDING_NOT_CREDITED'; END IF;

  SELECT public.vc_helix_paper_funding_commit(
    run_uuid,1,t2,-0.0002,100,'Regular',id2,cap-interval '1 second',
    cap+interval '1 millisecond',repeat('b',64)) INTO got;
  IF got->>'state'<>'RECORDED' THEN RAISE EXCEPTION 'QA_SHORT_SECOND_MISSING'; END IF;
  SELECT state_jsonb INTO s FROM public.vc_helix_paper_runs WHERE id=run_uuid;
  IF abs((s->>'balanceUsd')::numeric-999.98)>0.0000001 OR
     abs((s->'open'->>'fundingUsd')::numeric+0.02)>0.0000001
  THEN RAISE EXCEPTION 'QA_SHORT_NEGATIVE_FUNDING_NOT_DEBITED'; END IF;

  -- Duplicate after the SECOND settlement already advanced the sequence.
  SELECT public.vc_helix_paper_funding_commit(
    run_uuid,0,t1,0.0001,100,'Regular',id1,cap-interval '1 second',
    cap,repeat('a',64)) INTO got;
  IF got->>'state'<>'DUPLICATE' THEN
    RAISE EXCEPTION 'QA_SHORT_LATE_REPLAY_NOT_IDEMPOTENT'; END IF;

  -- Invalid source events cannot mutate the cash state.
  BEGIN
    PERFORM public.vc_helix_paper_funding_commit(
      run_uuid,2,cap-interval '10 seconds',0.0003,100,'Regular',
      'helix_funding_BTC_'||
        (extract(epoch FROM cap-interval '10 seconds')*1000)::bigint::text,
      cap-interval '1 second',cap+interval '2 milliseconds',repeat('c',64));
  EXCEPTION WHEN others THEN err:=SQLERRM; END;
  IF err NOT LIKE '%HELIX_FUNDING_SOURCE_OR_TIME_INVALID%' THEN
    RAISE EXCEPTION 'QA_IMMATURE_SETTLEMENT_WAS_ACCEPTED: %',err; END IF;

  err:='';
  BEGIN
    PERFORM public.vc_helix_paper_funding_commit(
      run_uuid,2,t2+interval '10 minutes',0.0003,100,'Special',
      'helix_funding_BTC_'||
        (extract(epoch FROM t2+interval '10 minutes')*1000)::bigint::text,
      cap-interval '1 second',cap+interval '2 milliseconds',repeat('c',64));
  EXCEPTION WHEN others THEN err:=SQLERRM; END;
  IF err NOT LIKE '%HELIX_FUNDING_SOURCE_OR_TIME_INVALID%' THEN
    RAISE EXCEPTION 'QA_SPECIAL_RATE_WAS_ACCEPTED: %',err; END IF;

  IF (SELECT count(*) FROM public.vc_helix_paper_ticks WHERE run_id=run_uuid)<>2 OR
     (SELECT count(*) FROM public.vc_helix_paper_funding_events WHERE run_id=run_uuid)<>2
  THEN RAISE EXCEPTION 'QA_INVALID_FUNDING_CREATED_RECEIPTS'; END IF;
END $checks$;
ROLLBACK;
