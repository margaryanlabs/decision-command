-- VETO HELIX / Charts QA only / V10 immutable run risk mandate.
-- Requires HELIX QA v1-v9, no automatic production deployment.
-- Drafts are owner writable, snapshots are not. No live trade activation.
CREATE TABLE IF NOT EXISTS public.vc_helix_paper_risk_snapshots(
 run_id uuid PRIMARY KEY REFERENCES public.vc_helix_paper_runs(id) ON DELETE RESTRICT,
 owner_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
 mode text NOT NULL CHECK(mode IN ('CAPITAL_GUARD','BALANCED','DYNAMIC')),
 risk_per_trade_pct numeric(6,3) NOT NULL CHECK(risk_per_trade_pct BETWEEN 0.01 AND 0.25),
 daily_stop_pct numeric(6,3) NOT NULL CHECK(daily_stop_pct BETWEEN 0.1 AND 1.5),
 gross_exposure_pct numeric(6,3) NOT NULL CHECK(gross_exposure_pct BETWEEN 1 AND 25),
 symbols text[] NOT NULL CHECK(cardinality(symbols) BETWEEN 1 AND 3
  AND symbols <@ ARRAY['BTC','ETH','SOL']::text[]
  AND cardinality(symbols)=
   (CASE WHEN array_position(symbols,'BTC') IS NULL THEN 0 ELSE 1 END
    +CASE WHEN array_position(symbols,'ETH') IS NULL THEN 0 ELSE 1 END
    +CASE WHEN array_position(symbols,'SOL') IS NULL THEN 0 ELSE 1 END)),
 direction text NOT NULL CHECK(direction IN ('BOTH','LONG_ONLY','SHORT_ONLY')),
 source_draft_edited_at timestamptz NOT NULL,
 peak_drawdown_pct numeric(6,3) NOT NULL CHECK(peak_drawdown_pct BETWEEN 2 AND 6),
 max_trades_per_day integer NOT NULL CHECK(max_trades_per_day BETWEEN 1 AND 4),
 maximum_holding_hours integer NOT NULL CHECK(maximum_holding_hours BETWEEN 1 AND 72),
 maximum_spread_bps integer NOT NULL CHECK(maximum_spread_bps BETWEEN 1 AND 12),
 minimum_book_depth_usd numeric(20,2) NOT NULL CHECK(minimum_book_depth_usd>=100000),
 leverage integer NOT NULL DEFAULT 1 CHECK(leverage=1),
 paper_only boolean NOT NULL DEFAULT true CHECK(paper_only=true),
 protocol_version integer NOT NULL DEFAULT 1 CHECK(protocol_version=1),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CONSTRAINT vc_helix_qa_snapshot_mode_caps CHECK(
 (mode='CAPITAL_GUARD' AND risk_per_trade_pct<=0.05
   AND daily_stop_pct<=0.5 AND gross_exposure_pct<=5
   AND peak_drawdown_pct=2 AND max_trades_per_day=1
   AND maximum_holding_hours=24 AND maximum_spread_bps=6
   AND minimum_book_depth_usd=300000)
 OR (mode='BALANCED' AND risk_per_trade_pct<=0.10
   AND daily_stop_pct<=1 AND gross_exposure_pct<=12
   AND peak_drawdown_pct=4 AND max_trades_per_day=2
   AND maximum_holding_hours=48 AND maximum_spread_bps=9
   AND minimum_book_depth_usd=200000)
 OR (mode='DYNAMIC' AND risk_per_trade_pct<=0.25
   AND daily_stop_pct<=1.5 AND gross_exposure_pct<=25
   AND peak_drawdown_pct=6 AND max_trades_per_day=4
   AND maximum_holding_hours=72 AND maximum_spread_bps=12
   AND minimum_book_depth_usd=100000)
 )
);
CREATE UNIQUE INDEX IF NOT EXISTS vc_helix_risk_snapshot_owner_idx
 ON public.vc_helix_paper_risk_snapshots(run_id,owner_user_id);
ALTER TABLE public.vc_helix_paper_risk_snapshots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.vc_helix_paper_risk_snapshots
 FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.vc_helix_paper_risk_snapshots TO authenticated;
GRANT SELECT,INSERT ON public.vc_helix_paper_risk_snapshots TO service_role;
DROP POLICY IF EXISTS vc_helix_paper_risk_snapshot_owner_read
 ON public.vc_helix_paper_risk_snapshots;
CREATE POLICY vc_helix_paper_risk_snapshot_owner_read
 ON public.vc_helix_paper_risk_snapshots FOR SELECT TO authenticated
 USING(owner_user_id=(SELECT auth.uid()) AND EXISTS(
  SELECT 1 FROM public.vc_helix_paper_runs r
  WHERE r.id=run_id AND r.owner_user_id=(SELECT auth.uid())
 ));

-- A snapshot cannot be updated or deleted through the application API.
-- Only service_role receives INSERT, and only the protected start RPC
-- (within a single DB transaction) creates a run and snapshots its draft.
CREATE OR REPLACE FUNCTION public.vc_helix_paper_qa_pilot_start(
  p_owner uuid,p_symbol text,p_virtual_usd numeric
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  g public.vc_helix_qa_pilot_gate%rowtype;
  v_invite public.vc_helix_qa_pilot_invites%rowtype;
  v_draft public.vc_helix_paper_risk_drafts%rowtype;
  n integer;
  v_id uuid:=gen_random_uuid();
  v_at timestamptz:=clock_timestamp();
  v_ms bigint:=(extract(epoch FROM v_at)*1000)::bigint;
  v_symbol text:=pg_catalog.upper(pg_catalog.btrim(p_symbol));
  v_state jsonb;
BEGIN
  IF p_owner IS NULL OR v_symbol NOT IN ('BTC','ETH','SOL') OR
     p_virtual_usd IS NULL OR p_virtual_usd<100 OR p_virtual_usd>100000
  THEN RAISE EXCEPTION 'INVALID_HELIX_QA_PILOT_INPUT'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('HELIX_QA_PILOT_MEMBER_CAP'));
  SELECT * INTO g FROM public.vc_helix_qa_pilot_gate
    WHERE id=true FOR UPDATE;
  IF NOT FOUND OR g.enabled IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'HELIX_QA_PILOT_GATE_DISABLED'; END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users
    WHERE id=p_owner AND email_confirmed_at IS NOT NULL
    AND is_anonymous=false) THEN
    RAISE EXCEPTION 'HELIX_QA_OWNER_NOT_VERIFIED'; END IF;
  SELECT * INTO v_invite FROM public.vc_helix_qa_pilot_invites
    WHERE owner_user_id=p_owner FOR UPDATE;
  IF NOT FOUND OR v_invite.status<>'APPROVED' OR
     v_invite.expires_at<=v_at THEN
    RAISE EXCEPTION 'HELIX_QA_PILOT_INVITE_REQUIRED'; END IF;
  SELECT * INTO v_draft FROM public.vc_helix_paper_risk_drafts
    WHERE owner_user_id=p_owner FOR SHARE;
  IF NOT FOUND OR v_draft.status<>'DRAFT' OR
     v_draft.server_enforced IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'HELIX_QA_RISK_DRAFT_REQUIRED';
  END IF;
  IF v_symbol<>ALL(v_draft.symbols) AND
     NOT(v_symbol=ANY(v_draft.symbols)) THEN
    RAISE EXCEPTION 'HELIX_QA_SYMBOL_EXCLUDED_BY_OWNER';
  END IF;
  SELECT count(*) INTO n FROM public.vc_helix_paper_runs;
  IF n>=12 THEN RAISE EXCEPTION 'HELIX_QA_MAX_TWELVE_PILOTS'; END IF;
  IF EXISTS (SELECT 1 FROM public.vc_helix_paper_runs
    WHERE owner_user_id=p_owner) THEN
    RAISE EXCEPTION 'HELIX_QA_ONE_PILOT_PER_OWNER'; END IF;
  v_state:=pg_catalog.jsonb_build_object(
    'runId',v_id,'ownerId',p_owner,'symbol',v_symbol,
    'source','BINANCE_USDM_CAPTURED_BOOK','status','RUNNING',
    'initialUsd',p_virtual_usd,'balanceUsd',p_virtual_usd,
    'highWaterUsd',p_virtual_usd,'dayStartEquityUsd',p_virtual_usd,
    'dayUtc',floor(extract(epoch FROM v_at)/86400)::integer,
    'sequence',0,'lastTickAt',0,'lastEntryEvidenceAt',0,
    'lastFundingAt',0,'open',NULL);
  INSERT INTO public.vc_helix_paper_runs(
    id,owner_user_id,symbol,status,state_jsonb)
  VALUES(v_id,p_owner,v_symbol,'RUNNING',v_state);
  INSERT INTO public.vc_helix_paper_risk_snapshots(
    run_id,owner_user_id,mode,risk_per_trade_pct,daily_stop_pct,
    gross_exposure_pct,symbols,direction,source_draft_edited_at,
    peak_drawdown_pct,max_trades_per_day,maximum_holding_hours,
    maximum_spread_bps,minimum_book_depth_usd)
  VALUES(
    v_id,p_owner,v_draft.mode,v_draft.risk_per_trade_pct,
    v_draft.daily_stop_pct,v_draft.gross_exposure_pct,
    v_draft.symbols,v_draft.direction,v_draft.last_edited_at,
    CASE v_draft.mode WHEN 'CAPITAL_GUARD' THEN 2
      WHEN 'BALANCED' THEN 4 ELSE 6 END,
    CASE v_draft.mode WHEN 'CAPITAL_GUARD' THEN 1
      WHEN 'BALANCED' THEN 2 ELSE 4 END,
    CASE v_draft.mode WHEN 'CAPITAL_GUARD' THEN 24
      WHEN 'BALANCED' THEN 48 ELSE 72 END,
    CASE v_draft.mode WHEN 'CAPITAL_GUARD' THEN 6
      WHEN 'BALANCED' THEN 9 ELSE 12 END,
    CASE v_draft.mode WHEN 'CAPITAL_GUARD' THEN 300000
      WHEN 'BALANCED' THEN 200000 ELSE 100000 END
  );
  UPDATE public.vc_helix_qa_pilot_invites
    SET status='CONSUMED',consumed_at=v_at,run_id=v_id
    WHERE owner_user_id=p_owner;
  RETURN pg_catalog.jsonb_build_object('state','QA_PILOT_READY',
    'run_id',v_id,'symbol',v_symbol,'paper_only',true,
    'risk_mode',v_draft.mode,'mandate_bound',true);
END
$$;
REVOKE ALL ON FUNCTION public.vc_helix_paper_qa_pilot_start(uuid,text,numeric)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vc_helix_paper_qa_pilot_start(uuid,text,numeric)
 TO service_role;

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
    LEFT JOIN public.vc_helix_paper_risk_snapshots m
      ON m.run_id=r.id AND m.owner_user_id=r.owner_user_id
    WHERE
      (r.status='RUNNING' AND g.enabled=true AND i.status='CONSUMED'
        AND m.run_id IS NOT NULL)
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
