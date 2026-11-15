-- VETO HELIX / QA-only v8 operator audit & chain verifier test.
-- Rolls back all accounts, ticks, operator actions and corrupt test data.
BEGIN;
INSERT INTO auth.users(id,email,aud,role,email_confirmed_at)
VALUES('90000000-0000-4000-8000-000000000091',
 'helix-chain-qa@invalid.example','authenticated','authenticated',clock_timestamp());
INSERT INTO public.vc_helix_paper_runs(id,owner_user_id,symbol,status,state_jsonb)
VALUES('a0000000-0000-4000-8000-000000000091',
 '90000000-0000-4000-8000-000000000091','BTC','RUNNING',
 pg_catalog.jsonb_set('{"runId":"a0000000-0000-4000-8000-000000000091","ownerId":"90000000-0000-4000-8000-000000000091","symbol":"BTC","source":"BINANCE_USDM_CAPTURED_BOOK","status":"RUNNING","sequence":0,"lastTickAt":0,"lastFundingAt":0,"lastEntryEvidenceAt":0,"open":null,"initialUsd":10000,"balanceUsd":10000,"dayStartEquityUsd":10000,"highWaterUsd":10000,"dayUtc":20780}'::jsonb,'{dayUtc}',pg_catalog.to_jsonb(pg_catalog.floor(pg_catalog.extract(epoch FROM pg_catalog.clock_timestamp())/86400)::bigint)));
DO $check$
DECLARE
  rid uuid:='a0000000-0000-4000-8000-000000000091';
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
