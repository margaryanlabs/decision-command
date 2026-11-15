-- HELIX QA v5: atomic modeled funding, identical replay, conflict refusal,
-- source chronology, shared chain with MARKET MARK and tenant RLS.
-- ONLY release QA. Rolls back every synthetic account, position and receipt.
BEGIN;
INSERT INTO auth.users (id,email,aud,role,email_confirmed_at) VALUES
 ('90000000-0000-4000-8000-000000000071',
  'helix-funding-qa-a@invalid.example','authenticated','authenticated',clock_timestamp()),
 ('90000000-0000-4000-8000-000000000072',
  'helix-funding-qa-b@invalid.example','authenticated','authenticated',clock_timestamp());
DO $setup$
DECLARE
  opened bigint:=(extract(epoch FROM clock_timestamp()-interval '4 hours')*1000)::bigint;
  now_ms bigint:=(extract(epoch FROM clock_timestamp())*1000)::bigint;
BEGIN
INSERT INTO public.vc_helix_paper_runs(id,owner_user_id,symbol,status,state_jsonb)
VALUES (
 'a0000000-0000-4000-8000-000000000071',
 '90000000-0000-4000-8000-000000000071','BTC','RISK_HALTED',
 pg_catalog.jsonb_build_object(
   'runId','a0000000-0000-4000-8000-000000000071',
   'ownerId','90000000-0000-4000-8000-000000000071',
   'symbol','BTC','source','BINANCE_USDM_CAPTURED_BOOK',
   'status','RISK_HALTED','sequence',0,'lastTickAt',now_ms-10000,
   'lastEntryEvidenceAt',opened-1000,'lastFundingAt',0,
   'initialUsd',10000,'balanceUsd',10000,'dayStartEquityUsd',10000,
   'highWaterUsd',10000,'dayUtc',floor(now_ms/86400000)::integer,
   'open',pg_catalog.jsonb_build_object(
     'decisionId','decision_funding_qa_001','side','LONG',
     'openedAt',opened,'entry',100,'quantity',2,'stop',95,
     'entryFeeUsd',0.14,'fundingUsd',0)
 )
);
END $setup$;

DO $test$
DECLARE
 rid uuid:='a0000000-0000-4000-8000-000000000071';
 captured timestamptz:=date_trunc('milliseconds',clock_timestamp())+interval '2 milliseconds';
 observed timestamptz;
 t1 timestamptz;
 t2 timestamptz;
 event1 text;
 event2 text;
 first jsonb;
 second jsonb;
 state jsonb;
 marked jsonb;
 ev jsonb;
 rejected text:='';
 v_balance numeric;
 v_opened bigint;
 v_last_tick bigint;
BEGIN
 observed:=captured-interval '1 second';
 t1:=date_trunc('milliseconds',clock_timestamp()-interval '2 hours')+interval '2 milliseconds';
 t2:=t1+interval '1 hour';
 event1:='helix_funding_BTC_'||(extract(epoch FROM t1)*1000)::bigint::text;
 event2:='helix_funding_BTC_'||(extract(epoch FROM t2)*1000)::bigint::text;
 SELECT (state_jsonb->>'lastTickAt')::bigint INTO v_last_tick
   FROM public.vc_helix_paper_runs WHERE id=rid;

 SELECT public.vc_helix_paper_funding_commit(
  rid,0,t1,0.0001,100,'Regular',event1,observed,captured,repeat('a',64))
 INTO first;
 IF first->>'state'<>'RECORDED' OR
    first->>'modeled_only'<>'true' THEN
   RAISE EXCEPTION 'QA_FUNDING_FIRST_NOT_COMMITTED'; END IF;
 SELECT public.vc_helix_paper_funding_commit(
  rid,0,t1,0.0001,100,'Regular',event1,observed,captured,repeat('a',64))
 INTO second;
 IF second->>'state'<>'DUPLICATE' THEN
   RAISE EXCEPTION 'QA_FUNDING_REPLAY_NOT_DEDUPED'; END IF;

 -- A later read of the same Binance economic settlement has a different
 -- source-capture digest, but must not debit the account again.
 SELECT public.vc_helix_paper_funding_commit(
  rid,0,t1,0.0001,100,'Regular',event1,observed,captured,repeat('d',64))
 INTO second;
 IF second->>'state'<>'DUPLICATE' OR
    second->>'original_source_sha256'<>repeat('a',64)
 THEN RAISE EXCEPTION 'QA_FUNDING_LATE_CAPTURE_REPLAY_FAILED'; END IF;

 BEGIN
  PERFORM public.vc_helix_paper_funding_commit(
   rid,0,t1,0.0002,100,'Regular',event1,observed,captured,repeat('a',64));
 EXCEPTION WHEN others THEN rejected:=SQLERRM; END;
 IF rejected NOT LIKE '%HELIX_FUNDING_CONFLICTING_REPLAY%' THEN
   RAISE EXCEPTION 'QA_FUNDING_CONFLICT_NOT_REJECTED: %',rejected; END IF;

 SELECT state_jsonb INTO state FROM public.vc_helix_paper_runs WHERE id=rid;
 IF abs((state->>'balanceUsd')::numeric-9999.98)>0.0000001 OR
    abs((state->'open'->>'fundingUsd')::numeric+0.02)>0.0000001 OR
    (state->>'lastFundingAt')::bigint <>
       (extract(epoch FROM t1)*1000)::bigint OR
    (state->>'lastTickAt')::bigint<>v_last_tick THEN
  RAISE EXCEPTION 'QA_LONG_FUNDING_ACCOUNTING_CORRUPT'; END IF;

 -- Negative finalized rate means long receives modeled funding.
 SELECT public.vc_helix_paper_funding_commit(
  rid,1,t2,-0.0002,100,'Regular',event2,
  observed,captured+interval '1 millisecond',repeat('b',64))
 INTO second;
 IF second->>'state'<>'RECORDED' THEN
   RAISE EXCEPTION 'QA_FUNDING_SECOND_NOT_COMMITTED'; END IF;
 SELECT state_jsonb INTO state FROM public.vc_helix_paper_runs WHERE id=rid;
 IF abs((state->>'balanceUsd')::numeric-10000.02)>0.0000001 OR
    abs((state->'open'->>'fundingUsd')::numeric-0.02)>0.0000001 OR
    (state->>'sequence')::bigint<>2 OR
    (SELECT count(*) FROM public.vc_helix_paper_funding_events WHERE run_id=rid)<>2
 THEN RAISE EXCEPTION 'QA_FUNDING_MULTI_SETTLEMENT_INTEGRITY'; END IF;

 -- A quote must continue at ordinal 3 with no funding cash modification,
 -- despite funding history's exchange_at older than market book observed_at.
 marked:=pg_catalog.jsonb_set(
   pg_catalog.jsonb_set(state,'{sequence}',to_jsonb(3)),
   '{lastTickAt}',
   to_jsonb((extract(epoch FROM captured+interval '2 milliseconds')*1000)::bigint)
 );
 ev:=pg_catalog.jsonb_build_object(
  'protocol','HELIX_PAPER_V1','mode','FORWARD_PAPER_ONLY','action','MARK',
  'modeledFill',null,'reason','FUNDING_RECONCILED_MODEL_ONLY');
 SELECT public.vc_helix_paper_commit(
  rid,2,captured+interval '2 milliseconds',
  captured+interval '1 millisecond',marked,ev,repeat('c',64))
 INTO second;
 IF second->>'state'<>'RECORDED' THEN
   RAISE EXCEPTION 'QA_MARK_AFTER_FUNDING_NOT_RECORDED'; END IF;

 SELECT state_jsonb INTO state FROM public.vc_helix_paper_runs WHERE id=rid;
 IF (state->>'sequence')::bigint<>3 OR
    (SELECT count(*) FROM public.vc_helix_paper_ticks WHERE run_id=rid)<>3 OR
    (SELECT count(*) FROM public.vc_helix_paper_funding_events WHERE run_id=rid)<>2
 THEN RAISE EXCEPTION 'QA_MARK_CHAIN_OR_FUNDING_COUNT_WRONG'; END IF;
 IF EXISTS (
  SELECT 1 FROM public.vc_helix_paper_funding_events f
  JOIN public.vc_helix_paper_ticks t ON t.run_id=f.run_id AND t.ordinal=f.ordinal
  WHERE f.run_id=rid AND
  (f.chain_hash<>t.chain_hash OR
   t.event_jsonb->>'action'<>'MODELED_FUNDING' OR
   t.event_jsonb->>'actualAccountCashflow'<>'false')
 ) THEN RAISE EXCEPTION 'QA_FUNDING_HASH_OR_MODE_DIVERGED'; END IF;
END $test$;

-- Independent read-only replay verifier must establish the same
-- immutable source/hash chain across two MODELED_FUNDING receipts + a MARK.
DO $verified$
DECLARE v jsonb;
BEGIN
  SELECT public.vc_helix_paper_qa_verify_chain(
    'a0000000-0000-4000-8000-000000000071') INTO v;
  IF v->>'state'<>'CHAIN_VERIFIED' OR
     (v->>'checked')::bigint<>3 OR
     (v->>'funding_receipts')::bigint<>2 OR
     v->>'mode'<>'MODELED_PAPER_NOT_EXCHANGE_ATTESTED'
  THEN RAISE EXCEPTION 'QA_HELIX_FUNDING_CHAIN_VERIFY_FAILED: %',v; END IF;
END $verified$;

-- Tampering with the current RUN status without an operator audit
-- must be detected even when the tick hashes are still intact.
UPDATE public.vc_helix_paper_runs SET
  status='PAUSED',
  state_jsonb=pg_catalog.jsonb_set(
    state_jsonb,'{status}','"PAUSED"'::jsonb
  )
WHERE id='a0000000-0000-4000-8000-000000000071';
DO $head_tamper$
DECLARE v jsonb;
BEGIN
  SELECT public.vc_helix_paper_qa_verify_chain(
    'a0000000-0000-4000-8000-000000000071') INTO v;
  IF v->>'state'<>'UNLOGGED_RUN_STATE_MUTATION' THEN
    RAISE EXCEPTION 'QA_HELIX_RUN_HEAD_TAMPER_UNDETECTED: %',v;
  END IF;
END $head_tamper$;
UPDATE public.vc_helix_paper_runs SET
  status='RISK_HALTED',
  state_jsonb=pg_catalog.jsonb_set(
    state_jsonb,'{status}','"RISK_HALTED"'::jsonb
  )
WHERE id='a0000000-0000-4000-8000-000000000071';

-- Simulate database receipt tampering within this rollback-only transaction.
-- The independent verifier must reject unchanged hash with modified payload.
UPDATE public.vc_helix_paper_ticks
 SET event_jsonb=pg_catalog.jsonb_set(event_jsonb,
  '{reason}','"MUTATED_QA_ONLY"'::jsonb)
 WHERE run_id='a0000000-0000-4000-8000-000000000071' AND ordinal=3;
DO $tampered$
DECLARE v jsonb;
BEGIN
  SELECT public.vc_helix_paper_qa_verify_chain(
    'a0000000-0000-4000-8000-000000000071') INTO v;
  IF v->>'state'<>'BROKEN_HASH_OR_PROTOCOL' OR
     (v->>'first_bad_ordinal')::bigint<>3
  THEN RAISE EXCEPTION 'QA_HELIX_HASH_TAMPER_NOT_DETECTED: %',v; END IF;
END $tampered$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000071',true);
DO $a$
BEGIN
  IF (SELECT count(*) FROM public.vc_helix_paper_funding_events)<>2
  THEN RAISE EXCEPTION 'QA_FUNDING_OWNER_A_VISIBILITY_FAILED'; END IF;
END $a$;
SELECT set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000072',true);
DO $b$
BEGIN
  IF (SELECT count(*) FROM public.vc_helix_paper_funding_events)<>0
  THEN RAISE EXCEPTION 'QA_FUNDING_OWNER_B_LEAK'; END IF;
END $b$;
RESET ROLE;
ROLLBACK;
