-- HELIX / Charts RELEASE QA ONLY / V12 null-safe event and chain gates.
-- Requires HELIX QA migrations V1-V11; never deploy to production here.
-- SECURITY INVOKER service-only; no PII, trading, cron or billing operations.
-- PostgreSQL NULL comparison is UNKNOWN, not TRUE. Older '<>' tests
-- could silently accept missing mode/action/state sequence in a JSON receipt.
-- Replace QA-only functions with fail-closed IS DISTINCT FROM semantics.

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
  v_risk public.vc_helix_paper_risk_snapshots%ROWTYPE;
  v_open_today bigint;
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
     p_source_sha256 IS NULL OR p_source_sha256 !~ '^[0-9a-f]{64}
     jsonb_typeof(p_next_state)<>'object' OR
     jsonb_typeof(p_event)<>'object' OR
     pg_catalog.length(p_next_state::text)>30000 OR
     pg_catalog.length(p_event::text)>20000 THEN
    RAISE EXCEPTION 'INVALID_HELIX_PROSPECTIVE_RECEIPT';
  END IF;
  IF p_event->>'mode' IS DISTINCT FROM 'FORWARD_PAPER_ONLY' OR
     p_event->>'protocol' IS DISTINCT FROM 'HELIX_PAPER_V1' THEN
    RAISE EXCEPTION 'UNAUTHORIZED_HELIX_PROTOCOL';
  END IF;
  v_action:=p_event->>'action';
  IF v_action IS NULL OR
     v_action NOT IN ('WAIT','OPEN','CLOSE','MARK','RISK_HALT') THEN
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
  IF v_status IS NULL OR
     v_status NOT IN ('RUNNING','PAUSED','RISK_HALTED') OR
     (r.status IN ('PAUSED','RISK_HALTED') AND v_status='RUNNING') OR
     p_next_state->>'runId' IS DISTINCT FROM r.id::text OR
     p_next_state->>'ownerId' IS DISTINCT FROM r.owner_user_id::text OR
     p_next_state->>'symbol' IS DISTINCT FROM r.symbol OR
     p_next_state->>'source' IS DISTINCT FROM 'BINANCE_USDM_CAPTURED_BOOK' OR
     (p_next_state->>'sequence')::bigint IS DISTINCT FROM v_sequence OR
     (p_next_state->>'lastTickAt')::bigint IS DISTINCT FROM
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
    -- Immutable operator-bound snapshot; a mutable owner risk draft is
    -- never consulted at order time and cannot raise an active budget.
    SELECT * INTO v_risk FROM public.vc_helix_paper_risk_snapshots
      WHERE run_id=r.id AND owner_user_id=r.owner_user_id FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'HELIX_QA_BOUND_RISK_MANDATE_REQUIRED';
    END IF;
    IF jsonb_typeof(p_event->'modeledFill') IS DISTINCT FROM 'object' OR
       jsonb_typeof(p_event->'decision') IS DISTINCT FROM 'object' OR
       r.status<>'RUNNING' OR
       (r.state_jsonb->'open') IS DISTINCT FROM 'null'::jsonb OR
       jsonb_typeof(p_next_state->'open')<>'object' OR
       p_event->'modeledFill'->>'kind' IS DISTINCT FROM 'OPEN' OR
       p_event->'decision'->>'state' IS NULL OR
       p_event->'decision'->>'state' NOT IN ('CANDIDATE_LONG','CANDIDATE_SHORT') OR
       p_next_state->'open'->>'decisionId' IS DISTINCT FROM p_event->'decision'->>'id' OR
       p_event->'modeledFill'->>'decisionId' IS DISTINCT FROM p_event->'decision'->>'id' OR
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

    -- Independent economic veto at the data-layer, even if the worker,
    -- REST payload or strategy model attempts a higher risk or side.
    IF r.symbol<>ALL(v_risk.symbols) AND
       NOT (r.symbol=ANY(v_risk.symbols)) THEN
      RAISE EXCEPTION 'HELIX_MANDATE_SYMBOL_BLOCKED';
    END IF;
    IF (v_risk.direction='LONG_ONLY' AND
        p_next_state->'open'->>'side'<>'LONG') OR
       (v_risk.direction='SHORT_ONLY' AND
        p_next_state->'open'->>'side'<>'SHORT') THEN
      RAISE EXCEPTION 'HELIX_MANDATE_DIRECTION_BLOCKED';
    END IF;
    IF (p_event->'modeledFill'->>'notionalUsd')::numeric>
         (r.state_jsonb->>'balanceUsd')::numeric *
         v_risk.gross_exposure_pct/100 + 0.0001 OR
       (abs((p_next_state->'open'->>'entry')::numeric -
           (p_next_state->'open'->>'stop')::numeric) *
         (p_next_state->'open'->>'quantity')::numeric +
         (p_event->'modeledFill'->>'notionalUsd')::numeric*0.002)>
         (r.state_jsonb->>'balanceUsd')::numeric *
         v_risk.risk_per_trade_pct/100 + 0.0001 THEN
      RAISE EXCEPTION 'HELIX_MANDATE_ENTRY_RISK_EXCEEDED';
    END IF;
    IF (r.state_jsonb->>'balanceUsd')::numeric <=
         (r.state_jsonb->>'dayStartEquityUsd')::numeric *
           (1-v_risk.daily_stop_pct/100) OR
       (r.state_jsonb->>'balanceUsd')::numeric <=
         (r.state_jsonb->>'highWaterUsd')::numeric *
           (1-v_risk.peak_drawdown_pct/100) THEN
      RAISE EXCEPTION 'HELIX_MANDATE_DRAWDOWN_STOP';
    END IF;
    SELECT count(*) INTO v_open_today FROM public.vc_helix_paper_ticks
      WHERE run_id=r.id AND event_jsonb->>'action'='OPEN'
        AND captured_at >=
          (pg_catalog.date_trunc('day',p_capture_at AT TIME ZONE 'UTC')
           AT TIME ZONE 'UTC')
        AND captured_at < p_capture_at;
    IF v_open_today>=v_risk.max_trades_per_day THEN
      RAISE EXCEPTION 'HELIX_MANDATE_DAILY_TRADE_CAP';
    END IF;
  ELSIF v_action='CLOSE' THEN
    IF jsonb_typeof(p_event->'modeledFill') IS DISTINCT FROM 'object' OR
       jsonb_typeof(r.state_jsonb->'open')<>'object' OR
       p_next_state->'open' IS DISTINCT FROM 'null'::jsonb OR
       p_event->'modeledFill'->>'kind' IS DISTINCT FROM 'CLOSE' OR
       p_event->'modeledFill'->>'side' IS DISTINCT FROM
         r.state_jsonb->'open'->>'side' OR
       p_event->'modeledFill'->>'decisionId' IS DISTINCT FROM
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
REVOKE ALL ON FUNCTION public.vc_helix_paper_commit(uuid,bigint,timestamptz,timestamptz,jsonb,jsonb,text)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vc_helix_paper_commit(uuid,bigint,timestamptz,timestamptz,jsonb,jsonb,text)
 TO service_role; OR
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
    -- Immutable operator-bound snapshot; a mutable owner risk draft is
    -- never consulted at order time and cannot raise an active budget.
    SELECT * INTO v_risk FROM public.vc_helix_paper_risk_snapshots
      WHERE run_id=r.id AND owner_user_id=r.owner_user_id FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'HELIX_QA_BOUND_RISK_MANDATE_REQUIRED';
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

    -- Independent economic veto at the data-layer, even if the worker,
    -- REST payload or strategy model attempts a higher risk or side.
    IF r.symbol<>ALL(v_risk.symbols) AND
       NOT (r.symbol=ANY(v_risk.symbols)) THEN
      RAISE EXCEPTION 'HELIX_MANDATE_SYMBOL_BLOCKED';
    END IF;
    IF (v_risk.direction='LONG_ONLY' AND
        p_next_state->'open'->>'side'<>'LONG') OR
       (v_risk.direction='SHORT_ONLY' AND
        p_next_state->'open'->>'side'<>'SHORT') THEN
      RAISE EXCEPTION 'HELIX_MANDATE_DIRECTION_BLOCKED';
    END IF;
    IF (p_event->'modeledFill'->>'notionalUsd')::numeric>
         (r.state_jsonb->>'balanceUsd')::numeric *
         v_risk.gross_exposure_pct/100 + 0.0001 OR
       (abs((p_next_state->'open'->>'entry')::numeric -
           (p_next_state->'open'->>'stop')::numeric) *
         (p_next_state->'open'->>'quantity')::numeric +
         (p_event->'modeledFill'->>'notionalUsd')::numeric*0.002)>
         (r.state_jsonb->>'balanceUsd')::numeric *
         v_risk.risk_per_trade_pct/100 + 0.0001 THEN
      RAISE EXCEPTION 'HELIX_MANDATE_ENTRY_RISK_EXCEEDED';
    END IF;
    IF (r.state_jsonb->>'balanceUsd')::numeric <=
         (r.state_jsonb->>'dayStartEquityUsd')::numeric *
           (1-v_risk.daily_stop_pct/100) OR
       (r.state_jsonb->>'balanceUsd')::numeric <=
         (r.state_jsonb->>'highWaterUsd')::numeric *
           (1-v_risk.peak_drawdown_pct/100) THEN
      RAISE EXCEPTION 'HELIX_MANDATE_DRAWDOWN_STOP';
    END IF;
    SELECT count(*) INTO v_open_today FROM public.vc_helix_paper_ticks
      WHERE run_id=r.id AND event_jsonb->>'action'='OPEN'
        AND captured_at >=
          (pg_catalog.date_trunc('day',p_capture_at AT TIME ZONE 'UTC')
           AT TIME ZONE 'UTC')
        AND captured_at < p_capture_at;
    IF v_open_today>=v_risk.max_trades_per_day THEN
      RAISE EXCEPTION 'HELIX_MANDATE_DAILY_TRADE_CAP';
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
REVOKE ALL ON FUNCTION public.vc_helix_paper_commit(uuid,bigint,timestamptz,timestamptz,jsonb,jsonb,text)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vc_helix_paper_commit(uuid,bigint,timestamptz,timestamptz,jsonb,jsonb,text)
 TO service_role;
-- HELIX / Charts QA only / v8 independent run-head audit.
-- Extends the service-only read verifier: only owner-audited operator
-- RISK_HALT may change the current state after the last Paper receipt.
-- NO writes, no production migration, no real orders.
CREATE OR REPLACE FUNCTION public.vc_helix_paper_qa_verify_chain(
  p_run_id uuid
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE
  r public.vc_helix_paper_runs%ROWTYPE;
  tick public.vc_helix_paper_ticks%ROWTYPE;
  f public.vc_helix_paper_funding_events%ROWTYPE;
  v_hash text:=pg_catalog.repeat('0',64);
  v_expected_hash text;
  v_next bigint:=1;
  v_last_at timestamptz;
  v_funding_count bigint:=0;
  v_old_state jsonb;
  v_cashflow numeric;
  v_expected_cashflow numeric;
  v_sign integer;
BEGIN
  IF p_run_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('state','INVALID_RUN_ID'); END IF;
  SELECT * INTO r FROM public.vc_helix_paper_runs WHERE id=p_run_id;
  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object('state','UNKNOWN_RUN'); END IF;
  IF r.sequence>100000 THEN
    RETURN pg_catalog.jsonb_build_object('state','REVIEW_REQUIRED_EVENT_CAP');
  END IF;
  FOR tick IN
    SELECT * FROM public.vc_helix_paper_ticks
      WHERE run_id=p_run_id ORDER BY ordinal
  LOOP
    IF tick.ordinal IS DISTINCT FROM v_next OR tick.prev_chain_hash IS DISTINCT FROM v_hash OR
       (v_last_at IS NOT NULL AND tick.captured_at<=v_last_at)
    THEN
      RETURN pg_catalog.jsonb_build_object('state','BROKEN_SEQUENCE',
        'first_bad_ordinal',tick.ordinal,'checked',v_next-1);
    END IF;
    v_expected_hash:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
      v_hash||':'||tick.source_sha256||':'||tick.ordinal::text||':'||
      tick.captured_at::text||':'||tick.event_jsonb::text||':'||
      tick.state_after_jsonb::text,'UTF8')),'hex');
    IF v_expected_hash IS DISTINCT FROM tick.chain_hash OR
       tick.event_jsonb->>'mode' IS DISTINCT FROM 'FORWARD_PAPER_ONLY' OR
       tick.event_jsonb->>'protocol' IS DISTINCT FROM 'HELIX_PAPER_V1' OR
       (tick.state_after_jsonb->>'sequence')::bigint IS DISTINCT FROM tick.ordinal
    THEN
      RETURN pg_catalog.jsonb_build_object('state','BROKEN_HASH_OR_PROTOCOL',
        'first_bad_ordinal',tick.ordinal,'checked',v_next-1);
    END IF;

    -- Valid cryptographic hashes cannot legitimize missing mandatory
    -- protocol fields. Deny blank actions including at ordinal 1.
    IF tick.event_jsonb->>'action' IS NULL OR
       tick.event_jsonb->>'action' NOT IN
        ('WAIT','OPEN','CLOSE','MARK','RISK_HALT','MODELED_FUNDING')
    THEN RETURN pg_catalog.jsonb_build_object(
      'state','BROKEN_HASH_OR_PROTOCOL','first_bad_ordinal',tick.ordinal,
      'checked',v_next-1); END IF;
    SELECT * INTO f FROM public.vc_helix_paper_funding_events
      WHERE run_id=p_run_id AND ordinal=tick.ordinal;
    IF tick.event_jsonb->>'action'='MODELED_FUNDING' THEN
      IF NOT FOUND THEN
        RETURN pg_catalog.jsonb_build_object('state','MISSING_FUNDING_RECEIPT',
          'first_bad_ordinal',tick.ordinal);
      END IF;
      IF tick.chain_hash<>f.chain_hash OR
         tick.prev_chain_hash<>f.prev_chain_hash OR
         tick.source_sha256<>f.source_sha256 OR
         tick.exchange_at<>f.funding_time OR
         tick.event_jsonb->>'eventId' IS DISTINCT FROM f.event_id OR
         tick.event_jsonb->>'actualAccountCashflow' IS DISTINCT FROM 'false' OR
         (tick.event_jsonb->>'fundingRate')::numeric IS DISTINCT FROM f.funding_rate OR
         (tick.event_jsonb->>'markPrice')::numeric IS DISTINCT FROM f.mark_price OR
         (tick.event_jsonb->>'quantity')::numeric IS DISTINCT FROM f.position_quantity OR
         (tick.event_jsonb->>'modeledCashflowUsd')::numeric IS DISTINCT FROM
           f.modeled_cashflow_usd OR
         (tick.state_after_jsonb->>'lastFundingAt')::bigint IS DISTINCT FROM
           (extract(epoch FROM f.funding_time)*1000)::bigint
      THEN
        RETURN pg_catalog.jsonb_build_object('state','FUNDING_LEDGER_DIVERGENCE',
          'first_bad_ordinal',tick.ordinal);
      END IF;
      v_sign:=CASE WHEN tick.state_after_jsonb->'open'->>'side'='LONG'
        THEN -1 WHEN tick.state_after_jsonb->'open'->>'side'='SHORT'
        THEN 1 ELSE 0 END;
      IF v_sign=0 OR
         abs(f.modeled_cashflow_usd -
           (v_sign*f.funding_rate*f.mark_price*f.position_quantity))>0.00000001
      THEN RETURN pg_catalog.jsonb_build_object(
        'state','FUNDING_MATH_DIVERGENCE','first_bad_ordinal',tick.ordinal);
      END IF;
      IF v_old_state IS NOT NULL THEN
        v_cashflow:=(tick.state_after_jsonb->>'balanceUsd')::numeric -
          (v_old_state->>'balanceUsd')::numeric;
        IF abs(v_cashflow-f.modeled_cashflow_usd)>0.00000001 OR
           abs((tick.state_after_jsonb->'open'->>'fundingUsd')::numeric -
               (v_old_state->'open'->>'fundingUsd')::numeric -
               f.modeled_cashflow_usd)>0.00000001
        THEN RETURN pg_catalog.jsonb_build_object(
          'state','FUNDING_STATE_CASH_MISMATCH',
          'first_bad_ordinal',tick.ordinal); END IF;
      END IF;
      v_funding_count:=v_funding_count+1;
    ELSIF FOUND THEN
      RETURN pg_catalog.jsonb_build_object('state','FUNDING_RECEIPT_ATTACHED_TO_MARKET_TICK',
        'first_bad_ordinal',tick.ordinal);
    END IF;
    v_hash:=tick.chain_hash;
    v_last_at:=tick.captured_at;
    v_old_state:=tick.state_after_jsonb;
    v_next:=v_next+1;
  END LOOP;

  IF r.sequence<>v_next-1 OR r.chain_hash<>v_hash OR
     (SELECT count(*) FROM public.vc_helix_paper_funding_events
       WHERE run_id=p_run_id)<>v_funding_count
  THEN RETURN pg_catalog.jsonb_build_object(
    'state','RUN_HEAD_OR_FUNDING_COUNT_MISMATCH','checked',v_next-1);
  END IF;
  IF r.sequence=0 THEN
    RETURN pg_catalog.jsonb_build_object('state','EMPTY_UNPROVEN',
      'checked',0,'mode','PAPER_ONLY'); END IF;
  -- An operator halt legitimately changes the current RUN row's status
  -- without an extra MARKET tick. Any other unreceipted mutation is a
  -- financial integrity incident. An owner-visible operator audit action
  -- must explain the only permitted difference.
  IF r.status IS DISTINCT FROM r.state_jsonb->>'status' OR
     (r.state_jsonb IS DISTINCT FROM v_old_state AND NOT (
       r.status='RISK_HALTED' AND
       r.state_jsonb=pg_catalog.jsonb_set(
         v_old_state,'{status}','"RISK_HALTED"'::jsonb
       ) AND
       EXISTS (
         SELECT 1 FROM public.vc_helix_operator_actions a
         WHERE a.run_id=r.id AND a.owner_user_id=r.owner_user_id
           AND a.action='PAPER_RISK_HALT'
           AND a.new_status='RISK_HALTED'
           AND a.recorded_at>=v_last_at
       )
     ))
  THEN RETURN pg_catalog.jsonb_build_object(
    'state','UNLOGGED_RUN_STATE_MUTATION',
    'checked',v_next-1);
  END IF;
  RETURN pg_catalog.jsonb_build_object('state','CHAIN_VERIFIED',
    'checked',v_next-1,'funding_receipts',v_funding_count,
    'last_chain_hash',v_hash,'mode','MODELED_PAPER_NOT_EXCHANGE_ATTESTED');
END
$$;
REVOKE ALL ON FUNCTION public.vc_helix_paper_qa_verify_chain(uuid)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vc_helix_paper_qa_verify_chain(uuid)
  TO service_role;
