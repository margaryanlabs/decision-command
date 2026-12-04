-- VETO HELIX / PROPOSED CHARTS-ONLY PAPER LEDGER.
--
-- REVIEW DOCUMENT, NOT AN APPLIED MIGRATION. Do not execute on production.
-- TARGET ONLY: VETO Charts Labs2 project zomtqhwbkzvgbaxfzxvs.
-- Never apply to Intelligence or release-QA without separate review.
--
-- Conversion to a migration must be done with the installed Supabase CLI
-- (supabase migration new ...) on the chosen Charts code checkout AFTER QA.
-- Does not open paid access, does not run real orders, no self-serve bot START.
--
-- Needs: SQL review, EXPLAIN indexes, owner/RLS tests, two-user isolation,
-- 24/7 scheduler, source attestation, restart/reconciliation QA.
BEGIN;

CREATE TABLE IF NOT EXISTS public.vc_helix_paper_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  symbol text NOT NULL CHECK(symbol IN ('BTC','ETH','SOL')),
  status text NOT NULL DEFAULT 'PAUSED'
    CHECK(status IN ('RUNNING','PAUSED','RISK_HALTED')),
  protocol text NOT NULL DEFAULT 'HELIX_PAPER_V1'
    CHECK(protocol='HELIX_PAPER_V1'),
  state_jsonb jsonb NOT NULL CHECK(jsonb_typeof(state_jsonb)='object'),
  sequence bigint NOT NULL DEFAULT 0 CHECK(sequence BETWEEN 0 AND 100000000),
  last_exchange_at timestamptz,
  last_capture_at timestamptz,
  chain_hash text NOT NULL DEFAULT repeat('0',64)
    CHECK(chain_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(owner_user_id,id)
);
CREATE INDEX IF NOT EXISTS vc_helix_worker_status_idx
  ON public.vc_helix_paper_runs(status,updated_at);
CREATE INDEX IF NOT EXISTS vc_helix_owner_recent_idx
  ON public.vc_helix_paper_runs(owner_user_id,created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS vc_helix_one_pilot_per_owner
  ON public.vc_helix_paper_runs(owner_user_id)
  WHERE status='RUNNING';

CREATE TABLE IF NOT EXISTS public.vc_helix_paper_ticks (
  run_id uuid NOT NULL REFERENCES public.vc_helix_paper_runs(id)
    ON DELETE RESTRICT,
  ordinal bigint NOT NULL CHECK(ordinal>0),
  captured_at timestamptz NOT NULL,
  exchange_at timestamptz NOT NULL,
  source_sha256 text NOT NULL CHECK(source_sha256 ~ '^[0-9a-f]{64}$'),
  prev_chain_hash text NOT NULL CHECK(prev_chain_hash ~ '^[0-9a-f]{64}$'),
  chain_hash text NOT NULL CHECK(chain_hash ~ '^[0-9a-f]{64}$'),
  event_jsonb jsonb NOT NULL CHECK(jsonb_typeof(event_jsonb)='object'),
  state_after_jsonb jsonb NOT NULL CHECK(jsonb_typeof(state_after_jsonb)='object'),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(run_id,ordinal),
  UNIQUE(run_id,captured_at)
);
CREATE INDEX IF NOT EXISTS vc_helix_paper_recent_idx
  ON public.vc_helix_paper_ticks(run_id,recorded_at DESC);

ALTER TABLE public.vc_helix_paper_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vc_helix_paper_ticks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.vc_helix_paper_runs,public.vc_helix_paper_ticks
  FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.vc_helix_paper_runs,public.vc_helix_paper_ticks
  TO authenticated;
GRANT SELECT,INSERT,UPDATE ON public.vc_helix_paper_runs TO service_role;
GRANT SELECT,INSERT ON public.vc_helix_paper_ticks TO service_role;
-- No UPDATE or DELETE on historical receipts, even for normal app roles.
DROP POLICY IF EXISTS vc_helix_run_owner_read ON public.vc_helix_paper_runs;
CREATE POLICY vc_helix_run_owner_read ON public.vc_helix_paper_runs
  FOR SELECT TO authenticated
  USING(owner_user_id=(SELECT auth.uid()));
DROP POLICY IF EXISTS vc_helix_tick_owner_read ON public.vc_helix_paper_ticks;
CREATE POLICY vc_helix_tick_owner_read ON public.vc_helix_paper_ticks
  FOR SELECT TO authenticated
  USING(EXISTS(
    SELECT 1 FROM public.vc_helix_paper_runs r
    WHERE r.id=run_id AND r.owner_user_id=(SELECT auth.uid())
  ));

-- A server-only reader: no interaction with existing Paper tables or billing.
CREATE OR REPLACE FUNCTION public.vc_helix_paper_worker_list()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
  SELECT COALESCE(pg_catalog.jsonb_agg(state_jsonb ORDER BY updated_at,id),'[]'::jsonb)
  FROM (SELECT state_jsonb,updated_at,id
    FROM public.vc_helix_paper_runs
    WHERE status='RUNNING' OR
      (status IN ('PAUSED','RISK_HALTED') AND
       jsonb_typeof(state_jsonb->'open')='object')
    ORDER BY updated_at,id LIMIT 13) r
$$;
REVOKE ALL ON FUNCTION public.vc_helix_paper_worker_list()
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vc_helix_paper_worker_list()
  TO service_role;

-- Atomic compare-and-swap receipt. Called ONLY by the isolated Edge Worker
-- running with a server secret on Charts. This cannot place real orders.
CREATE OR REPLACE FUNCTION public.vc_helix_paper_commit(
  p_run_id uuid,
  p_expected_sequence bigint,
  p_capture_at timestamptz,
  p_exchange_at timestamptz,
  p_next_state jsonb,
  p_event jsonb,
  p_source_sha256 text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  r public.vc_helix_paper_runs%ROWTYPE;
  old_event public.vc_helix_paper_ticks%ROWTYPE;
  v_now timestamptz:=clock_timestamp();
  v_sequence bigint;
  v_hash text;
  v_status text;
  v_action text;
BEGIN
  IF p_run_id IS NULL OR p_capture_at IS NULL OR p_exchange_at IS NULL OR
     p_capture_at>v_now+interval '3 seconds' OR
     p_capture_at<v_now-interval '35 seconds' OR
     p_exchange_at>p_capture_at OR
     p_exchange_at<p_capture_at-interval '20 seconds' OR
     p_source_sha256 !~ '^[0-9a-f]{64}$' OR
     jsonb_typeof(p_next_state)<>'object' OR
     jsonb_typeof(p_event)<>'object' OR
     pg_catalog.length(p_next_state::text)>30000 OR
     pg_catalog.length(p_event::text)>20000 THEN
    RAISE EXCEPTION 'INVALID_HELIX_PROSPECTIVE_RECEIPT';
  END IF;
  IF p_event->>'mode'<>'FORWARD_PAPER_ONLY' OR
     p_event->>'protocol'<>'HELIX_PAPER_V1' THEN
    RAISE EXCEPTION 'UNAUTHORIZED_HELIX_PROTOCOL';
  END IF;
  v_action:=p_event->>'action';
  IF v_action NOT IN ('WAIT','OPEN','CLOSE','MARK','RISK_HALT') THEN
    RAISE EXCEPTION 'INVALID_HELIX_PAPER_ACTION';
  END IF;
  SELECT * INTO r FROM public.vc_helix_paper_runs
    WHERE id=p_run_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'UNKNOWN_HELIX_RUN'; END IF;

  IF r.sequence<>p_expected_sequence THEN
    IF p_expected_sequence>=0 AND p_expected_sequence<r.sequence THEN
      SELECT * INTO old_event FROM public.vc_helix_paper_ticks
        WHERE run_id=r.id AND ordinal=p_expected_sequence+1;
      IF FOUND AND old_event.source_sha256=p_source_sha256 AND
         old_event.captured_at=p_capture_at THEN
        RETURN jsonb_build_object('state','DUPLICATE');
      END IF;
    END IF;
    RAISE EXCEPTION 'HELIX_SEQUENCE_CONFLICT';
  END IF;
  IF r.last_capture_at IS NOT NULL AND p_capture_at<=r.last_capture_at THEN
    RAISE EXCEPTION 'HELIX_CAPTURE_NOT_MONOTONIC';
  END IF;
  IF r.last_exchange_at IS NOT NULL AND p_exchange_at<=r.last_exchange_at THEN
    RAISE EXCEPTION 'HELIX_EXCHANGE_CLOCK_REPLAY';
  END IF;
  IF p_capture_at<r.created_at THEN
    RAISE EXCEPTION 'HELIX_CAPTURE_PRECEDES_RUN';
  END IF;
  v_sequence:=r.sequence+1;
  v_status:=p_next_state->>'status';
  IF v_status NOT IN ('RUNNING','PAUSED','RISK_HALTED') OR
     (r.status IN ('PAUSED','RISK_HALTED') AND v_status='RUNNING') OR
     p_next_state->>'runId'<>r.id::text OR
     p_next_state->>'ownerId'<>r.owner_user_id::text OR
     p_next_state->>'symbol'<>r.symbol OR
     p_next_state->>'source'<>'BINANCE_USDM_CAPTURED_BOOK' OR
     (p_next_state->>'sequence')::bigint<>v_sequence OR
     (p_next_state->>'lastTickAt')::bigint<>
       (extract(epoch FROM p_capture_at)*1000)::bigint OR
     p_next_state->>'initialUsd' IS NULL THEN
     RAISE EXCEPTION 'HELIX_STATE_TRANSITION_INVALID';
  END IF;
  -- Immutable owner and seed capital for every Paper tick.
  -- Funding is handled by a DIFFERENT future verified settlement ledger.
  IF p_next_state->'initialUsd' IS DISTINCT FROM r.state_jsonb->'initialUsd'
     OR p_next_state->>'lastEntryEvidenceAt' IS NULL
     OR p_next_state->>'lastFundingAt' IS NULL
     OR p_next_state->'lastFundingAt' IS DISTINCT FROM r.state_jsonb->'lastFundingAt'
     OR p_next_state->>'balanceUsd' IS NULL
     OR p_next_state->>'dayStartEquityUsd' IS NULL
     OR (p_next_state->>'balanceUsd')::numeric < 0
     OR (p_next_state->>'dayStartEquityUsd')::numeric <= 0
     OR (p_next_state->>'highWaterUsd')::numeric <= 0 THEN
    RAISE EXCEPTION 'HELIX_IMMUTABLE_FINANCIAL_STATE';
  END IF;

  IF v_action='OPEN' THEN
    IF jsonb_typeof(p_event->'modeledFill') IS DISTINCT FROM 'object' OR
       jsonb_typeof(p_event->'decision') IS DISTINCT FROM 'object' OR
       r.status<>'RUNNING' OR
       (r.state_jsonb->'open') IS DISTINCT FROM 'null'::jsonb OR
       jsonb_typeof(p_next_state->'open')<>'object' OR
       p_event->'modeledFill'->>'kind' IS DISTINCT FROM 'OPEN' OR
       p_event->'decision'->>'state' IS NULL OR
       p_event->'decision'->>'state' NOT IN ('CANDIDATE_LONG','CANDIDATE_SHORT') OR
       p_next_state->'open'->>'decisionId'<>p_event->'decision'->>'id' OR
       p_event->'modeledFill'->>'decisionId'<>p_event->'decision'->>'id' OR
       p_next_state->'open'->>'side' IS DISTINCT FROM p_event->'modeledFill'->>'side' OR
       p_next_state->'open'->>'side' NOT IN ('LONG','SHORT') OR
       p_next_state->'open'->>'fundingUsd' IS DISTINCT FROM '0' OR
       (p_next_state->>'lastEntryEvidenceAt')::bigint <=
         (r.state_jsonb->>'lastEntryEvidenceAt')::bigint THEN
      RAISE EXCEPTION 'HELIX_OPEN_TRANSITION_INVALID';
    END IF;
    -- Internal double-entry control: the modeled opening fee must equal
    -- the cash debit; notional and position dimensions must reconcile.
    IF p_event->'modeledFill'->>'modeledPrice' IS NULL OR
       p_event->'modeledFill'->>'quantity' IS NULL OR
       p_event->'modeledFill'->>'notionalUsd' IS NULL OR
       p_event->'modeledFill'->>'feeUsd' IS NULL OR
       p_next_state->'open'->>'stop' IS NULL OR
       p_next_state->'open'->>'entry' IS NULL OR
       p_next_state->'open'->>'quantity' IS NULL OR
       p_next_state->'open'->>'entryFeeUsd' IS NULL OR
       p_next_state->'open'->>'openedAt' IS NULL OR
       (p_next_state->'open'->>'openedAt')::bigint<>
         (extract(epoch FROM p_capture_at)*1000)::bigint OR
       ((p_next_state->'open'->>'side'='LONG' AND
          (p_next_state->'open'->>'stop')::numeric>=
          (p_next_state->'open'->>'entry')::numeric) OR
        (p_next_state->'open'->>'side'='SHORT' AND
          (p_next_state->'open'->>'stop')::numeric<=
          (p_next_state->'open'->>'entry')::numeric)) OR
       (p_event->'modeledFill'->>'modeledPrice')::numeric<=0 OR
       (p_event->'modeledFill'->>'quantity')::numeric<=0 OR
       (p_event->'modeledFill'->>'notionalUsd')::numeric<20 OR
       (p_event->'modeledFill'->>'feeUsd')::numeric<0 OR
       (p_next_state->'open'->>'stop')::numeric<=0 OR
       abs((p_next_state->'open'->>'entry')::numeric -
           (p_event->'modeledFill'->>'modeledPrice')::numeric)>0.000001 OR
       abs((p_next_state->'open'->>'quantity')::numeric -
           (p_event->'modeledFill'->>'quantity')::numeric)>0.000000001 OR
       abs((p_next_state->'open'->>'entryFeeUsd')::numeric -
           (p_event->'modeledFill'->>'feeUsd')::numeric)>0.000001 OR
       abs((p_event->'modeledFill'->>'notionalUsd')::numeric -
           (p_event->'modeledFill'->>'modeledPrice')::numeric *
           (p_event->'modeledFill'->>'quantity')::numeric)>0.0001 OR
       abs((p_event->'modeledFill'->>'feeUsd')::numeric -
           (p_event->'modeledFill'->>'notionalUsd')::numeric*0.0007)>0.0001 OR
       abs((r.state_jsonb->>'balanceUsd')::numeric -
           (p_next_state->>'balanceUsd')::numeric -
           (p_event->'modeledFill'->>'feeUsd')::numeric)>0.0001 OR
       (p_event->'modeledFill'->>'notionalUsd')::numeric >
         (r.state_jsonb->>'balanceUsd')::numeric*0.25+0.0001 OR
       (abs((p_next_state->'open'->>'entry')::numeric -
            (p_next_state->'open'->>'stop')::numeric) *
         (p_next_state->'open'->>'quantity')::numeric +
         (p_event->'modeledFill'->>'notionalUsd')::numeric*0.002) >
           (r.state_jsonb->>'balanceUsd')::numeric*0.0025+0.0001 THEN
      RAISE EXCEPTION 'HELIX_OPEN_FINANCIAL_INVARIANT';
    END IF;
  ELSIF v_action='CLOSE' THEN
    IF jsonb_typeof(p_event->'modeledFill') IS DISTINCT FROM 'object' OR
       jsonb_typeof(r.state_jsonb->'open')<>'object' OR
       p_next_state->'open' IS DISTINCT FROM 'null'::jsonb OR
       p_event->'modeledFill'->>'kind' IS DISTINCT FROM 'CLOSE' OR
       p_event->'modeledFill'->>'side' IS DISTINCT FROM
         r.state_jsonb->'open'->>'side' OR
       p_event->'modeledFill'->>'decisionId'<>
          r.state_jsonb->'open'->>'decisionId' OR
       p_next_state->'lastEntryEvidenceAt' IS DISTINCT FROM
          r.state_jsonb->'lastEntryEvidenceAt' THEN
      RAISE EXCEPTION 'HELIX_CLOSE_TRANSITION_INVALID';
    END IF;
    IF p_event->'modeledFill'->>'modeledPrice' IS NULL OR
       p_event->'modeledFill'->>'quantity' IS NULL OR
       p_event->'modeledFill'->>'feeUsd' IS NULL OR
       p_event->'modeledFill'->>'grossPnlUsd' IS NULL OR
       p_event->'modeledFill'->>'netPnlUsd' IS NULL OR
       (p_event->'modeledFill'->>'modeledPrice')::numeric<=0 OR
       (p_event->'modeledFill'->>'quantity')::numeric<=0 OR
       (p_event->'modeledFill'->>'feeUsd')::numeric<0 OR
       abs((p_event->'modeledFill'->>'quantity')::numeric -
           (r.state_jsonb->'open'->>'quantity')::numeric)>0.000000001 OR
       abs((p_event->'modeledFill'->>'feeUsd')::numeric -
          (p_event->'modeledFill'->>'modeledPrice')::numeric *
          (r.state_jsonb->'open'->>'quantity')::numeric*0.0007)>0.0001 OR
       abs((p_event->'modeledFill'->>'grossPnlUsd')::numeric -
          ((p_event->'modeledFill'->>'modeledPrice')::numeric -
           (r.state_jsonb->'open'->>'entry')::numeric) *
           (r.state_jsonb->'open'->>'quantity')::numeric *
           CASE WHEN r.state_jsonb->'open'->>'side'='LONG' THEN 1 ELSE -1 END
          )>0.0001 OR
       abs((p_event->'modeledFill'->>'netPnlUsd')::numeric -
           ((p_event->'modeledFill'->>'grossPnlUsd')::numeric -
            (r.state_jsonb->'open'->>'entryFeeUsd')::numeric -
            (p_event->'modeledFill'->>'feeUsd')::numeric +
            (r.state_jsonb->'open'->>'fundingUsd')::numeric))>0.0001 OR
       abs((p_next_state->>'balanceUsd')::numeric -
         greatest(0,(r.state_jsonb->>'balanceUsd')::numeric+
             (p_event->'modeledFill'->>'grossPnlUsd')::numeric -
             (p_event->'modeledFill'->>'feeUsd')::numeric))>0.0001 THEN
      RAISE EXCEPTION 'HELIX_CLOSE_FINANCIAL_INVARIANT';
    END IF;
  ELSE
    -- A WAIT, MARK, or HALT must NEVER mint/erase virtual capital or
    -- silently change the research-entry evidence or a position.
    IF p_next_state->'open' IS DISTINCT FROM r.state_jsonb->'open' OR
       p_event->'modeledFill' IS DISTINCT FROM 'null'::jsonb OR
       p_next_state->'balanceUsd' IS DISTINCT FROM r.state_jsonb->'balanceUsd' OR
       p_next_state->'lastEntryEvidenceAt' IS DISTINCT FROM
          r.state_jsonb->'lastEntryEvidenceAt' THEN
      RAISE EXCEPTION 'HELIX_NONFILL_FINANCIAL_MUTATION';
    END IF;
  END IF;
  IF v_action='RISK_HALT' AND v_status<>'RISK_HALTED' THEN
    RAISE EXCEPTION 'HELIX_HALT_NOT_ENFORCED';
  END IF;
  v_hash:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
    r.chain_hash||':'||p_source_sha256||':'||v_sequence::text||':'||
      p_capture_at::text||':'||p_event::text||':'||p_next_state::text,'UTF8')),'hex');
  INSERT INTO public.vc_helix_paper_ticks(run_id,ordinal,captured_at,exchange_at,
    source_sha256,prev_chain_hash,chain_hash,event_jsonb,state_after_jsonb)
  VALUES(r.id,v_sequence,p_capture_at,p_exchange_at,
    p_source_sha256,r.chain_hash,v_hash,p_event,p_next_state);
  UPDATE public.vc_helix_paper_runs SET
    state_jsonb=p_next_state,sequence=v_sequence,status=v_status,
    last_capture_at=p_capture_at,last_exchange_at=p_exchange_at,
    chain_hash=v_hash,updated_at=v_now WHERE id=r.id;
  RETURN pg_catalog.jsonb_build_object('state','RECORDED','sequence',v_sequence,
    'chain_hash',v_hash);
END
$$;
REVOKE ALL ON FUNCTION public.vc_helix_paper_commit(
  uuid,bigint,timestamptz,timestamptz,jsonb,jsonb,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vc_helix_paper_commit(
  uuid,bigint,timestamptz,timestamptz,jsonb,jsonb,text)
  TO service_role;
COMMIT;

-- REVIEW NOTES:
-- 1. Manual pilot creation must be a separate service-role-only audited flow.
-- 2. Explicit verified HELIX member proof is not provided: NO self-serve START.
-- 3. Service-role table insert/update permissions remain privileged; restrict
--    project deployments/operators, and consider a dedicated restricted role.
-- 4. Funding transition uses separate applyHelixPaperFunding and must become
--    an independently reconciled, event-sourced DB transaction before launch.
-- 5. Source hash proves payload consistency only, not an exchange attestation.
-- 6. Funded beta/live money and 500-seat billing are NOT authorized by this file.
-- 7. No automatic cron here; no changes to existing Paper/Billing tables.
