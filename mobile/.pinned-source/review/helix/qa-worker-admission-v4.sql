-- HELIX Charts release QA / v4. 2026-11-15.
-- Hardened worker admission list + independent OPEN gate.
-- Requires v1 + v2 + v3 QA migrations. No cron, secrets or user billing.
-- Do NOT apply to production; this is the QA-only review artifact.
CREATE OR REPLACE FUNCTION public.vc_helix_paper_worker_list()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
  SELECT COALESCE(pg_catalog.jsonb_agg(
    r.state_jsonb ORDER BY r.updated_at,r.id),'[]'::jsonb)
  FROM (
    SELECT r.id,r.updated_at,r.state_jsonb
    FROM public.vc_helix_paper_runs r
    LEFT JOIN public.vc_helix_qa_pilot_invites i
      ON i.run_id=r.id AND i.owner_user_id=r.owner_user_id
    LEFT JOIN public.vc_helix_qa_pilot_gate g ON g.id=true
    WHERE
      (r.status='RUNNING' AND g.enabled=true AND i.status='CONSUMED')
      OR jsonb_typeof(r.state_jsonb->'open')='object'
    ORDER BY r.updated_at,r.id LIMIT 13
  ) r
$$;
REVOKE ALL ON FUNCTION public.vc_helix_paper_worker_list()
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vc_helix_paper_worker_list()
  TO service_role;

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
    -- Second, independent server-enforced admission gate. A stale worker,
    -- manually created RUNNING row or forged candidate cannot bypass it.
    -- A disabled gate never blocks a CLOSE or protective mark.
    IF NOT EXISTS (
      SELECT 1 FROM public.vc_helix_qa_pilot_gate g
      JOIN public.vc_helix_qa_pilot_invites i
        ON i.owner_user_id=r.owner_user_id AND i.run_id=r.id
      WHERE g.id=true AND g.enabled=true AND i.status='CONSUMED'
    ) THEN
      RAISE EXCEPTION 'HELIX_QA_ADMISSION_DISABLED';
    END IF;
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
