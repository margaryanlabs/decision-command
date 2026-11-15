-- HELIX / QA v13 risk-accounting head: deliberately forged financial
-- state transitions MUST fail. Every row is transactionally rolled back.
BEGIN;
INSERT INTO auth.users(id,email,aud,role,email_confirmed_at)
VALUES('90000000-0000-4000-8000-000000000141',
       'qa-helix-risk-head@invalid.example','authenticated',
       'authenticated',clock_timestamp());
INSERT INTO auth.users(id,email,aud,role,email_confirmed_at)
VALUES
 ('90000000-0000-4000-8000-000000000142','qa-helix-risk-day@invalid.example',
 'authenticated','authenticated',clock_timestamp()),
 ('90000000-0000-4000-8000-000000000143','qa-helix-risk-mark@invalid.example',
 'authenticated','authenticated',clock_timestamp());
INSERT INTO public.vc_helix_paper_runs(
 id,owner_user_id,symbol,status,state_jsonb)
SELECT 'a0000000-0000-4000-8000-000000000141'::uuid,
 '90000000-0000-4000-8000-000000000141'::uuid,'BTC','RUNNING',
 pg_catalog.jsonb_build_object(
   'runId','a0000000-0000-4000-8000-000000000141',
   'ownerId','90000000-0000-4000-8000-000000000141',
   'symbol','BTC','source','BINANCE_USDM_CAPTURED_BOOK',
   'status','RUNNING','sequence',0,'lastTickAt',0,'lastFundingAt',0,
   'lastEntryEvidenceAt',0,'open',null,'initialUsd',10000,
   'balanceUsd',10000,'dayStartEquityUsd',10000,'highWaterUsd',10000,
   'dayUtc',floor(extract(epoch FROM clock_timestamp())/86400)::bigint);
INSERT INTO public.vc_helix_paper_runs(
 id,owner_user_id,symbol,status,state_jsonb)
SELECT 'a0000000-0000-4000-8000-000000000142'::uuid,
 '90000000-0000-4000-8000-000000000142'::uuid,'BTC','RUNNING',
 pg_catalog.jsonb_build_object(
   'runId','a0000000-0000-4000-8000-000000000142',
   'ownerId','90000000-0000-4000-8000-000000000142',
   'symbol','BTC','source','BINANCE_USDM_CAPTURED_BOOK',
   'status','RUNNING','sequence',0,'lastTickAt',0,'lastFundingAt',0,
   'lastEntryEvidenceAt',0,'open',null,'initialUsd',10000,
   'balanceUsd',10000,'dayStartEquityUsd',10000,'highWaterUsd',10000,
   'dayUtc',floor(extract(epoch FROM clock_timestamp())/86400)::bigint-1);
INSERT INTO public.vc_helix_paper_runs(
 id,owner_user_id,symbol,status,state_jsonb)
SELECT 'a0000000-0000-4000-8000-000000000143'::uuid,
 '90000000-0000-4000-8000-000000000143'::uuid,'BTC','RUNNING',
 pg_catalog.jsonb_build_object(
   'runId','a0000000-0000-4000-8000-000000000143',
   'ownerId','90000000-0000-4000-8000-000000000143',
   'symbol','BTC','source','BINANCE_USDM_CAPTURED_BOOK',
   'status','RUNNING','sequence',0,'lastTickAt',0,'lastFundingAt',0,
   'lastEntryEvidenceAt',0,
   'open',pg_catalog.jsonb_build_object(
      'decisionId','decision_qa_mark_001','side','LONG',
      'openedAt', (extract(epoch FROM clock_timestamp())*1000)::bigint-86400000,
      'entry',100,'quantity',2,'stop',99,'entryFeeUsd',0.14,'fundingUsd',0),
   'initialUsd',10000,'balanceUsd',10000,
   'dayStartEquityUsd',10000,'highWaterUsd',10000,
   'dayUtc',floor(extract(epoch FROM clock_timestamp())/86400)::bigint-1);
DO $verify$
DECLARE
 rid uuid;
 base jsonb;
 candidate jsonb;
 receipt jsonb;
 result jsonb;
 received text;
 capture timestamptz:=date_trunc('milliseconds',clock_timestamp())+
  interval '5 milliseconds';
 capms bigint;
 current_day bigint;
 marked_equity numeric;
BEGIN
 capms:=(extract(epoch FROM capture)*1000)::bigint;
 current_day:=floor(extract(epoch FROM capture)/86400)::bigint;
 rid:='a0000000-0000-4000-8000-000000000141';
 SELECT state_jsonb INTO base FROM public.vc_helix_paper_runs WHERE id=rid;
 candidate:=jsonb_set(jsonb_set(base,'{sequence}',to_jsonb(1)),
   '{lastTickAt}',to_jsonb(capms));
 receipt:=jsonb_build_object('protocol','HELIX_PAPER_V1',
   'mode','FORWARD_PAPER_ONLY','action','WAIT',
   'reason','QA_INTRADAY_RISK_STATE','modeledFill',null);

 received:=NULL;
 BEGIN
  PERFORM public.vc_helix_paper_commit(rid,0,capture,
   capture-interval '1 millisecond',
   jsonb_set(candidate,'{dayStartEquityUsd}','1'::jsonb),
   receipt,repeat('a',64));
 EXCEPTION WHEN others THEN received:=SQLERRM; END;
 IF received IS DISTINCT FROM 'HELIX_QA_INTRADAY_RISK_RESET_FORBIDDEN'
 THEN RAISE EXCEPTION 'QA_INTRADAY_FORGERY_NOT_REJECTED: %',received; END IF;

 received:=NULL;
 BEGIN
  PERFORM public.vc_helix_paper_commit(rid,0,capture,
   capture-interval '1 millisecond',
   jsonb_set(candidate,'{highWaterUsd}','9990'::jsonb),
   receipt,repeat('a',64));
 EXCEPTION WHEN others THEN received:=SQLERRM; END;
 IF received IS DISTINCT FROM 'HELIX_QA_RISK_ACCOUNTING_HEAD_INVALID'
 THEN RAISE EXCEPTION 'QA_PEAK_DECREASE_NOT_REJECTED: %',received; END IF;

 received:=NULL;
 BEGIN
  PERFORM public.vc_helix_paper_commit(rid,0,capture,
   capture-interval '1 millisecond',
   jsonb_set(candidate,'{dayUtc}',to_jsonb(current_day-1)),
   receipt,repeat('a',64));
 EXCEPTION WHEN others THEN received:=SQLERRM; END;
 IF received IS DISTINCT FROM 'HELIX_QA_RISK_ACCOUNTING_HEAD_INVALID'
 THEN RAISE EXCEPTION 'QA_FORGED_UTC_DAY_NOT_REJECTED: %',received; END IF;

 SELECT public.vc_helix_paper_commit(rid,0,capture,
   capture-interval '1 millisecond',candidate,receipt,repeat('a',64))
   INTO result;
 IF result->>'state'<>'RECORDED'
 THEN RAISE EXCEPTION 'QA_VALID_WAIT_BLOCKED: %',result; END IF;

 -- Crossing a UTC boundary while FLAT permits only the old balance as
 -- the new day's risk-equity denominator.
 rid:='a0000000-0000-4000-8000-000000000142';
 SELECT state_jsonb INTO base FROM public.vc_helix_paper_runs WHERE id=rid;
 candidate:=jsonb_set(jsonb_set(
   jsonb_set(base,'{sequence}',to_jsonb(1)),
   '{lastTickAt}',to_jsonb(capms)),
   '{dayUtc}',to_jsonb(current_day));

 received:=NULL;
 BEGIN
  PERFORM public.vc_helix_paper_commit(rid,0,capture,
   capture-interval '1 millisecond',
   jsonb_set(candidate,'{dayStartEquityUsd}','100'::jsonb),
   receipt,repeat('b',64));
 EXCEPTION WHEN others THEN received:=SQLERRM; END;
 IF received IS DISTINCT FROM 'HELIX_QA_DAY_ROLLOVER_EQUITY_MISMATCH'
 THEN RAISE EXCEPTION 'QA_FLAT_ROLLOVER_FORGED: %',received; END IF;

 SELECT public.vc_helix_paper_commit(rid,0,capture,
   capture-interval '1 millisecond',candidate,receipt,repeat('b',64))
 INTO result;
 IF result->>'state'<>'RECORDED'
 THEN RAISE EXCEPTION 'QA_VALID_FLAT_ROLLOVER_BLOCKED: %',result; END IF;

 -- OPEN rollover must be calculated from the quoted bid, not a
 -- free-form browser/worker-supplied risk reset.
 rid:='a0000000-0000-4000-8000-000000000143';
 SELECT state_jsonb INTO base FROM public.vc_helix_paper_runs WHERE id=rid;
 marked_equity:=10000+(98*0.9997-100)*2-(98*0.9997)*2*0.0007;
 candidate:=jsonb_set(jsonb_set(jsonb_set(jsonb_set(
   base,'{sequence}',to_jsonb(1)),
   '{lastTickAt}',to_jsonb(capms)),
   '{dayUtc}',to_jsonb(current_day)),
   '{dayStartEquityUsd}',to_jsonb(marked_equity));
 receipt:=jsonb_build_object('protocol','HELIX_PAPER_V1',
  'mode','FORWARD_PAPER_ONLY','action','MARK',
  'reason','QA_MARK_ROLLOVER','modeledFill',null,
  'quote',jsonb_build_object('bid',98,'ask',98.02));

 received:=NULL;
 BEGIN
  PERFORM public.vc_helix_paper_commit(rid,0,capture,
   capture-interval '1 millisecond',
   jsonb_set(candidate,'{dayStartEquityUsd}','9999'::jsonb),
   receipt,repeat('c',64));
 EXCEPTION WHEN others THEN received:=SQLERRM; END;
 IF received IS DISTINCT FROM 'HELIX_QA_DAY_ROLLOVER_EQUITY_MISMATCH'
 THEN RAISE EXCEPTION 'QA_OPEN_MARK_ROLLOVER_FORGED: %',received; END IF;

 received:=NULL;
 BEGIN
  PERFORM public.vc_helix_paper_commit(rid,0,capture,
   capture-interval '1 millisecond',candidate,
   receipt-'quote',repeat('c',64));
 EXCEPTION WHEN others THEN received:=SQLERRM; END;
 IF received IS DISTINCT FROM 'HELIX_QA_ROLLOVER_MARK_SOURCE_MISSING'
 THEN RAISE EXCEPTION 'QA_ROLLOVER_MISSING_QUOTE_ALLOWED: %',received; END IF;

 SELECT public.vc_helix_paper_commit(rid,0,capture,
   capture-interval '1 millisecond',candidate,receipt,repeat('c',64))
 INTO result;
 IF result->>'state'<>'RECORDED'
 THEN RAISE EXCEPTION 'QA_VALID_MARK_ROLLOVER_BLOCKED: %',result; END IF;

 IF (SELECT count(*) FROM public.vc_helix_paper_ticks)<>3
 THEN RAISE EXCEPTION 'QA_RISK_RECEIPT_COUNT_NOT_3'; END IF;
END $verify$;
ROLLBACK;
