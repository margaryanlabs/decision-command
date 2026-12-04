-- VETO CHARTS V176 — REVIEW ONLY / STAGING SQL PROPOSAL.
-- NOT EXECUTED, NOT A MIGRATION, NEVER DIRECTLY APPLY IN PRODUCTION.
-- Source derives from real LABS2 Charts security-definer RPC.
-- Existing auth/owner scope, limit <=40, no ledger writes must be preserved.
-- Legacy BUY fill with HALT tick at 2026-11-14 04:21 UTC is shown as
-- JOIN_MISSING_OR_MISMATCH, not silently missing from the decision chain.
-- Does not rewrite prior records, invent audit hashes, or authorize trades.
-- Before staging: review Postgres function ownership, grants and API RLS.
-- Before production: run 2-user owner isolation and public observer negatives.
begin;

CREATE OR REPLACE FUNCTION public.veto_chart_paper_decision_chain_v140(p_run_id uuid, p_limit integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET "TimeZone" TO 'UTC'
AS $function$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_run public.veto_chart_paper_agents%ROWTYPE;
  v_records jsonb;
BEGIN
  IF p_run_id IS NULL OR p_limit IS NULL OR p_limit<1 OR p_limit>40 THEN
    RAISE EXCEPTION 'INVALID_PAPER_CHAIN_REQUEST' USING ERRCODE='22023';
  END IF;
  -- One source of truth: anonymous may inspect public observer only.
  -- Private owner rows are never selected unless auth.uid() is verified.
  SELECT a.* INTO v_run
  FROM public.veto_chart_paper_agents a
  WHERE a.id=p_run_id AND
    (a.public_observer IS TRUE OR
      (v_uid IS NOT NULL AND a.public_observer IS FALSE AND a.owner_user_id=v_uid));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'PAPER_RUN_NOT_FOUND' USING ERRCODE='42501';
  END IF;

  WITH recent AS (
    SELECT
      t.run_id,t.slot,t.observed_at,t.recorded_at,t.decision,t.market_price,
      f.id AS fill_id,f.action AS fill_action,f.pnl_usd,
      f.fee_usd,f.modeled_price,f.recorded_at AS fill_recorded_at,
      ta.event_hash AS decision_audit_hash,fa.event_hash AS fill_audit_hash,
      ta.seq AS decision_audit_seq,fa.seq AS fill_audit_seq
    FROM public.veto_chart_paper_ticks t
    LEFT JOIN public.veto_chart_paper_fills f
      ON f.run_id=t.run_id AND f.slot=t.slot
    LEFT JOIN public.veto_chart_paper_audit_chain ta
      ON ta.run_id=t.run_id AND ta.event_slot=t.slot AND ta.event_type='TICK'
    LEFT JOIN public.veto_chart_paper_audit_chain fa
      ON fa.run_id=t.run_id AND fa.event_slot=t.slot AND fa.event_type='FILL'
    WHERE t.run_id=p_run_id
      AND (t.decision IN ('BUY','CLOSE')
        OR (t.decision='HALT' AND f.id IS NOT NULL))
    ORDER BY t.slot DESC
    LIMIT p_limit
  )
  SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'decision_id',
      r.run_id::text||'/'||pg_catalog.to_char(r.slot AT TIME ZONE 'UTC','YYYYMMDD"T"HH24MISS.US"Z"'),
    'paper_run_id',r.run_id,
    'slot',r.slot,
    'decision',r.decision,
    'market_price',r.market_price,
    'observed_at',r.observed_at,
    'recorded_at',r.recorded_at,
    'execution_id',r.fill_id,
    'execution',r.fill_action,
    'execution_recorded_at',r.fill_recorded_at,
    'modeled_price',CASE WHEN r.fill_id IS NOT NULL THEN r.modeled_price ELSE NULL END,
    'fee_usd',CASE WHEN r.fill_id IS NOT NULL THEN r.fee_usd ELSE NULL END,
    'outcome_id',CASE WHEN r.decision='CLOSE' AND r.fill_action='CLOSE'
      THEN r.fill_id ELSE NULL END,
    'realized_pnl_usd',CASE WHEN r.decision='CLOSE' AND r.fill_action='CLOSE'
      THEN r.pnl_usd ELSE NULL END,
    'state',CASE
      WHEN r.fill_id IS NULL OR r.decision IS DISTINCT FROM r.fill_action
        THEN 'JOIN_MISSING_OR_MISMATCH'
      WHEN r.decision='BUY' THEN 'OPEN_NO_REALIZED_OUTCOME'
      WHEN r.decision='CLOSE' THEN 'CLOSED_MODELED_OUTCOME'
      ELSE 'UNEXPECTED' END,
    'audit_record_status',CASE
      WHEN r.decision_audit_hash IS NOT NULL AND r.fill_audit_hash IS NOT NULL
        THEN 'V117_AUDIT_RECORDS_PRESENT'
      ELSE 'PRE_V117_OR_AUDIT_UNAVAILABLE' END,
    'decision_audit_hash',r.decision_audit_hash,
    'execution_audit_hash',r.fill_audit_hash,
    'decision_audit_seq',r.decision_audit_seq,
    'execution_audit_seq',r.fill_audit_seq
  ) ORDER BY r.slot DESC),'[]'::jsonb)
  INTO v_records FROM recent r;

  RETURN pg_catalog.jsonb_build_object(
    'kind','VETO_CHARTS_PAPER_CHAIN_V140',
    'schema_version',1,
    'paper_run_id',p_run_id,
    'symbol',v_run.symbol,
    'strategy',v_run.strategy,
    'public_observer',v_run.public_observer,
    'decision_identity','PERSISTED_TICK_PRIMARY_KEY_RUN_ID_PLUS_SLOT',
    'execution_identity','PERSISTED_FILL_UUID',
    'has_chart_scenario_link',false,
    'historical_backfill_performed',false,
    'auditor','V117_ROWS_WHEN_PRESENT_NOT_INDEPENDENT_ARCHIVE',
    'authorizes_real_trade',false,
    'limit',p_limit,
    'records',v_records,
    'record_count',pg_catalog.jsonb_array_length(v_records)
  );
END
$function$;

commit;
