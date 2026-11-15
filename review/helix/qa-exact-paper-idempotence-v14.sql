-- HELIX / Charts release QA v14. Corrects day-start and peak-equity
-- reset attacks in vc_helix_paper_commit. Strengthens exact idempotence over v13. No production or scheduling.
-- Keep all v10 owner-bound Paper OPEN and financial-veto checks.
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
  v_next_day bigint;
  v_prev_day bigint;
  v_old_high numeric;
  v_new_high numeric;
  v_old_balance numeric;
  v_new_balance numeric;
  v_reference_quote jsonb;
  v_prior_open jsonb;
  v_exit_price numeric;
  v_marked_equity numeric;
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
         old_event.captured_at=p_capture_at AND
         old_event.exchange_at=p_exchange_at AND
         old_event.event_jsonb IS NOT DISTINCT FROM p_event AND
         old_event.state_after_jsonb IS NOT DISTINCT FROM p_next_state THEN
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

  -- v12: core risk accounting must be independent of the browser,
  -- strategy and untrusted next-state fields. A legal WAIT/MARK cannot
  -- reset the daily loss denominator or reduce the peak equity watermark.
  v_next_day:=pg_catalog.floor(extract(epoch FROM p_capture_at)/86400)::bigint;
  v_prev_day:=(r.state_jsonb->>'dayUtc')::bigint;
  v_old_high:=(r.state_jsonb->>'highWaterUsd')::numeric;
  v_new_high:=(p_next_state->>'highWaterUsd')::numeric;
  v_old_balance:=(r.state_jsonb->>'balanceUsd')::numeric;
  v_new_balance:=(p_next_state->>'balanceUsd')::numeric;
  IF v_prev_day IS NULL OR v_next_day<v_prev_day OR
     (p_next_state->>'dayUtc')::bigint IS DISTINCT FROM v_next_day OR
     v_old_high IS NULL OR v_new_high IS NULL OR
     v_new_high + 0.0001 < v_old_high OR
     (p_next_state->'open' IS NOT DISTINCT FROM 'null'::jsonb AND
      v_new_high + 0.0001 < v_new_balance) THEN
     RAISE EXCEPTION 'HELIX_QA_RISK_ACCOUNTING_HEAD_INVALID';
  END IF;

  IF v_prev_day=v_next_day THEN
    IF p_next_state->'dayStartEquityUsd' IS DISTINCT FROM
       r.state_jsonb->'dayStartEquityUsd' THEN
      RAISE EXCEPTION 'HELIX_QA_INTRADAY_RISK_RESET_FORBIDDEN';
    END IF;
  ELSE
    -- Only a genuine UTC-day rollover can update daily start equity.
    -- When an open position exists, compute marked equity from the
    -- prior financial state and the actual quoted bid/ask in this
    -- receipt, including the simulator's adverse slippage (3 bps)
    -- and exit fee (7 bps). A fabricated next-state denominator is
    -- not accepted. The market receipt is still NOT venue attestation.
    v_prior_open:=r.state_jsonb->'open';
    v_reference_quote:=p_event->'quote';
    v_marked_equity:=v_old_balance;
    IF pg_catalog.jsonb_typeof(v_prior_open)='object' THEN
      IF pg_catalog.jsonb_typeof(v_reference_quote) IS DISTINCT FROM 'object' OR
         v_reference_quote->>'bid' IS NULL OR
         v_reference_quote->>'ask' IS NULL OR
         (v_reference_quote->>'bid')::numeric<=0 OR
         (v_reference_quote->>'ask')::numeric <=
           (v_reference_quote->>'bid')::numeric OR
         v_prior_open->>'side' NOT IN ('LONG','SHORT') THEN
        RAISE EXCEPTION 'HELIX_QA_ROLLOVER_MARK_SOURCE_MISSING';
      END IF;
      v_exit_price:=(CASE WHEN v_prior_open->>'side'='LONG'
        THEN (v_reference_quote->>'bid')::numeric * 0.9997
        ELSE (v_reference_quote->>'ask')::numeric * 1.0003 END);
      v_marked_equity:=v_old_balance+
        (v_exit_price-(v_prior_open->>'entry')::numeric) *
        (v_prior_open->>'quantity')::numeric *
        (CASE WHEN v_prior_open->>'side'='LONG' THEN 1 ELSE -1 END)-
        v_exit_price*(v_prior_open->>'quantity')::numeric*0.0007;
    END IF;
    IF v_marked_equity<=0 OR
       pg_catalog.abs(
         (p_next_state->>'dayStartEquityUsd')::numeric-
         v_marked_equity)>0.0001 THEN
      RAISE EXCEPTION 'HELIX_QA_DAY_ROLLOVER_EQUITY_MISMATCH';
    END IF;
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
REVOKE ALL ON FUNCTION public.vc_helix_paper_commit(
 uuid,bigint,timestamptz,timestamptz,jsonb,jsonb,text)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vc_helix_paper_commit(
 uuid,bigint,timestamptz,timestamptz,jsonb,jsonb,text) TO service_role;
