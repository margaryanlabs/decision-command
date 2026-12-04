-- VETO HELIX / Charts RELEASE QA ONLY / v5 modeled settled funding.
-- PRECONDITIONS: QA migrations v1-v4 already installed.
-- No user API keys. No exchange account cashflows. NO real trading.
-- This stores simulated funding cashflows modeled from public historical data.
-- A SHA-256 source receipt proves payload consistency, NOT Binance attestation.
-- DO NOT apply to VETO Charts production or Intelligence.
CREATE TABLE IF NOT EXISTS public.vc_helix_paper_funding_events (
  run_id uuid NOT NULL REFERENCES public.vc_helix_paper_runs(id) ON DELETE RESTRICT,
  funding_time timestamptz NOT NULL,
  event_id text NOT NULL CHECK(event_id ~ '^helix_funding_(BTC|ETH|SOL)_[0-9]{13}$'),
  ordinal bigint NOT NULL CHECK(ordinal>0),
  decision_id text NOT NULL CHECK(char_length(decision_id) BETWEEN 8 AND 128),
  rate_type text NOT NULL DEFAULT 'Regular' CHECK(rate_type='Regular'),
  funding_rate numeric(20,12) NOT NULL CHECK(abs(funding_rate)<=0.01),
  mark_price numeric(24,8) NOT NULL CHECK(mark_price>0),
  position_quantity numeric(24,12) NOT NULL CHECK(position_quantity>0),
  modeled_cashflow_usd numeric(24,12) NOT NULL,
  source_observed_at timestamptz NOT NULL,
  source_sha256 text NOT NULL CHECK(source_sha256 ~ '^[0-9a-f]{64}$'),
  prev_chain_hash text NOT NULL CHECK(prev_chain_hash ~ '^[0-9a-f]{64}$'),
  chain_hash text NOT NULL CHECK(chain_hash ~ '^[0-9a-f]{64}$'),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (run_id,funding_time),
  UNIQUE (run_id,event_id),
  UNIQUE (run_id,ordinal),
  FOREIGN KEY(run_id,ordinal) REFERENCES public.vc_helix_paper_ticks(run_id,ordinal)
    ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS vc_helix_funding_recent_idx
  ON public.vc_helix_paper_funding_events(run_id,funding_time DESC);
ALTER TABLE public.vc_helix_paper_funding_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.vc_helix_paper_funding_events
  FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.vc_helix_paper_funding_events TO authenticated;
GRANT SELECT,INSERT ON public.vc_helix_paper_funding_events TO service_role;
DROP POLICY IF EXISTS vc_helix_funding_owner_read
  ON public.vc_helix_paper_funding_events;
CREATE POLICY vc_helix_funding_owner_read
  ON public.vc_helix_paper_funding_events FOR SELECT TO authenticated
  USING(EXISTS (
    SELECT 1 FROM public.vc_helix_paper_runs r
    WHERE r.id=run_id AND r.owner_user_id=(SELECT auth.uid())
  ));

CREATE OR REPLACE FUNCTION public.vc_helix_paper_funding_commit(
  p_run_id uuid,
  p_expected_sequence bigint,
  p_funding_time timestamptz,
  p_funding_rate numeric,
  p_mark_price numeric,
  p_rate_type text,
  p_event_id text,
  p_source_observed_at timestamptz,
  p_capture_at timestamptz,
  p_source_sha256 text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  r public.vc_helix_paper_runs%ROWTYPE;
  e public.vc_helix_paper_funding_events%ROWTYPE;
  v_now timestamptz:=clock_timestamp();
  v_open jsonb;
  v_qty numeric;
  v_old_balance numeric;
  v_old_funding numeric;
  v_cashflow numeric;
  v_balance numeric;
  v_new_funding numeric;
  v_side text;
  v_next jsonb;
  v_event jsonb;
  v_chain text;
  v_ordinal bigint;
  v_settled_ms bigint;
  v_last_funding_ms bigint;
  v_opened_ms bigint;
  v_quote_ms bigint;
BEGIN
  IF p_run_id IS NULL OR p_funding_time IS NULL OR
     p_funding_rate IS NULL OR p_mark_price IS NULL OR
     p_event_id IS NULL OR p_source_observed_at IS NULL OR
     p_capture_at IS NULL OR p_source_sha256 IS NULL OR
     p_rate_type IS DISTINCT FROM 'Regular' OR
     p_funding_rate > 0.01 OR p_funding_rate < -0.01 OR
     p_mark_price <= 0 OR p_mark_price > 100000000 OR
     p_source_sha256 !~ '^[0-9a-f]{64}$' OR
     p_capture_at > v_now + interval '3 seconds' OR
     p_capture_at < v_now - interval '35 seconds' OR
     p_source_observed_at > p_capture_at OR
     p_source_observed_at < p_capture_at - interval '20 seconds' OR
     p_funding_time > p_source_observed_at - interval '60 seconds' OR
     p_funding_time < p_source_observed_at - interval '7 days'
  THEN RAISE EXCEPTION 'HELIX_FUNDING_SOURCE_OR_TIME_INVALID'; END IF;
  v_settled_ms:=(extract(epoch FROM p_funding_time)*1000)::bigint;
  IF p_event_id !~ '^helix_funding_(BTC|ETH|SOL)_[0-9]{13}$'
  THEN RAISE EXCEPTION 'HELIX_FUNDING_EVENT_ID_INVALID'; END IF;

  SELECT * INTO r FROM public.vc_helix_paper_runs
   WHERE id=p_run_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'HELIX_FUNDING_RUN_MISSING'; END IF;

  IF p_event_id IS DISTINCT FROM ('helix_funding_'||r.symbol||'_'||v_settled_ms::text)
  THEN RAISE EXCEPTION 'HELIX_FUNDING_EVENT_SYMBOL_OR_TIME_MISMATCH'; END IF;
  -- Duplicate check precedes expected-sequence check, so a scheduler retry
  -- after later market ticks is still safely detected as a duplicate.
  SELECT * INTO e FROM public.vc_helix_paper_funding_events
    WHERE run_id=r.id AND funding_time=p_funding_time;
  IF FOUND THEN
    IF e.event_id=p_event_id AND
       e.funding_rate=p_funding_rate AND e.mark_price=p_mark_price AND
       e.source_sha256=p_source_sha256
    THEN RETURN pg_catalog.jsonb_build_object(
      'state','DUPLICATE','sequence',e.ordinal,'modeled_only',true); END IF;
    RAISE EXCEPTION 'HELIX_FUNDING_CONFLICTING_REPLAY';
  END IF;

  IF r.sequence<>p_expected_sequence OR p_expected_sequence<0
  THEN RAISE EXCEPTION 'HELIX_FUNDING_SEQUENCE_CONFLICT'; END IF;
  IF r.last_capture_at IS NOT NULL AND p_capture_at<=r.last_capture_at
  THEN RAISE EXCEPTION 'HELIX_FUNDING_CAPTURE_NOT_MONOTONIC'; END IF;
  v_open:=r.state_jsonb->'open';
  IF jsonb_typeof(v_open) IS DISTINCT FROM 'object' OR
     r.state_jsonb->>'status' IS DISTINCT FROM r.status OR
     r.state_jsonb->>'runId' IS DISTINCT FROM r.id::text OR
     r.state_jsonb->>'ownerId' IS DISTINCT FROM r.owner_user_id::text OR
     r.state_jsonb->>'symbol' IS DISTINCT FROM r.symbol OR
     r.state_jsonb->>'source' IS DISTINCT FROM 'BINANCE_USDM_CAPTURED_BOOK' OR
     (r.state_jsonb->>'sequence')::bigint IS DISTINCT FROM r.sequence OR
     (r.state_jsonb->>'lastTickAt') IS NULL OR
     v_open->>'decisionId' IS NULL OR
     v_open->>'side' NOT IN ('LONG','SHORT') OR
     v_open->>'quantity' IS NULL OR
     v_open->>'openedAt' IS NULL OR
     v_open->>'fundingUsd' IS NULL OR
     r.state_jsonb->>'lastFundingAt' IS NULL OR
     r.state_jsonb->>'balanceUsd' IS NULL
  THEN RAISE EXCEPTION 'HELIX_FUNDING_POSITION_CORRUPT'; END IF;
  v_qty:=(v_open->>'quantity')::numeric;
  v_opened_ms:=(v_open->>'openedAt')::bigint;
  v_last_funding_ms:=(r.state_jsonb->>'lastFundingAt')::bigint;
  v_quote_ms:=(r.state_jsonb->>'lastTickAt')::bigint;
  v_old_balance:=(r.state_jsonb->>'balanceUsd')::numeric;
  v_old_funding:=(v_open->>'fundingUsd')::numeric;
  v_side:=v_open->>'side';
  IF v_qty<=0 OR v_qty>1000000000 OR
     v_opened_ms<1 OR v_settled_ms<=v_opened_ms OR
     v_settled_ms<=v_last_funding_ms OR
     v_old_balance<0 OR v_old_funding IS NULL OR
     (r.state_jsonb->>'initialUsd')::numeric<=0 OR
     v_quote_ms<0 THEN
     RAISE EXCEPTION 'HELIX_FUNDING_POSITION_OR_CHRONOLOGY_INVALID';
  END IF;
  v_cashflow:=(CASE WHEN v_side='LONG' THEN -1 ELSE 1 END)*
      p_mark_price*v_qty*p_funding_rate;
  v_balance:=v_old_balance+v_cashflow;
  v_new_funding:=v_old_funding+v_cashflow;
  IF v_balance<0 OR v_balance>100000000000 OR
     abs(v_cashflow) > (r.state_jsonb->>'initialUsd')::numeric*0.1 THEN
     RAISE EXCEPTION 'HELIX_FUNDING_CASHFLOW_REQUIRES_REVIEW';
  END IF;
  v_ordinal:=r.sequence+1;
  v_next:=jsonb_set(
    jsonb_set(
      jsonb_set(
        jsonb_set(r.state_jsonb,'{balanceUsd}',to_jsonb(v_balance)),
        '{open,fundingUsd}',to_jsonb(v_new_funding)
      ),'{lastFundingAt}',to_jsonb(v_settled_ms)
    ),'{sequence}',to_jsonb(v_ordinal)
  );
  -- lastTickAt and last_exchange_at remain market-book clocks. A historical
  -- settled funding event must never masquerade as a live quote.
  v_event:=pg_catalog.jsonb_build_object(
    'protocol','HELIX_PAPER_V1','action','MODELED_FUNDING',
    'mode','FORWARD_PAPER_ONLY',
    'eventId',p_event_id,'rateType',p_rate_type,
    'decisionId',v_open->>'decisionId','symbol',r.symbol,
    'fundingTime',v_settled_ms,'fundingRate',p_funding_rate,
    'markPrice',p_mark_price,'quantity',v_qty,
    'modeledCashflowUsd',v_cashflow,'modeledBalanceAfterUsd',v_balance,
    'source','BINANCE_USDM_PUBLIC_FUNDING_HISTORY',
    'sourceIndependentlyAttested',false,'actualAccountCashflow',false,
    'sourceObservedAt',(extract(epoch FROM p_source_observed_at)*1000)::bigint
  );
  v_chain:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
    r.chain_hash||':'||p_source_sha256||':'||v_ordinal::text||':'||
    p_capture_at::text||':'||v_event::text||':'||v_next::text,'UTF8')),'hex');

  INSERT INTO public.vc_helix_paper_ticks(
    run_id,ordinal,captured_at,exchange_at,source_sha256,prev_chain_hash,
    chain_hash,event_jsonb,state_after_jsonb)
  VALUES(r.id,v_ordinal,p_capture_at,p_funding_time,p_source_sha256,
    r.chain_hash,v_chain,v_event,v_next);

  INSERT INTO public.vc_helix_paper_funding_events(
    run_id,funding_time,event_id,ordinal,decision_id,rate_type,
    funding_rate,mark_price,position_quantity,modeled_cashflow_usd,
    source_observed_at,source_sha256,prev_chain_hash,chain_hash)
  VALUES(r.id,p_funding_time,p_event_id,v_ordinal,
    v_open->>'decisionId',p_rate_type,p_funding_rate,p_mark_price,
    v_qty,v_cashflow,p_source_observed_at,p_source_sha256,r.chain_hash,v_chain);

  UPDATE public.vc_helix_paper_runs SET
    state_jsonb=v_next,sequence=v_ordinal,last_capture_at=p_capture_at,
    chain_hash=v_chain,updated_at=v_now
  WHERE id=r.id;
  RETURN pg_catalog.jsonb_build_object(
    'state','RECORDED','sequence',v_ordinal,'modeled_only',true,
    'funding_event_id',p_event_id,'chain_hash',v_chain);
END
$$;
REVOKE ALL ON FUNCTION public.vc_helix_paper_funding_commit(
  uuid,bigint,timestamptz,numeric,numeric,text,text,timestamptz,timestamptz,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vc_helix_paper_funding_commit(
  uuid,bigint,timestamptz,numeric,numeric,text,text,timestamptz,timestamptz,text)
  TO service_role;

-- IMPORTANT: no schedule and no automatic activation. CLI review before prod.
