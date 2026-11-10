-- VETO Charts V116 / owner-scoped, strictly read-only forward Paper surveillance.
-- No reset of agents, history backfill, trade signals, or real-exchange orders.
-- Time periods anchored at query time, never chosen by performance.
-- A source hash TAG is not a cryptographic signature nor a complete execution policy attestation.
CREATE OR REPLACE FUNCTION public.veto_chart_paper_surveillance(p_run_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=''
AS $function$
DECLARE
  v_owner uuid := (select auth.uid());
  v_run public.veto_chart_paper_agents%rowtype;
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_boundary timestamptz;
  v_start timestamptz;
  v_finish timestamptz;
  v_ticks bigint;
  v_closes bigint;
  v_first timestamptz;
  v_last timestamptz;
  v_first_equity numeric;
  v_last_equity numeric;
  v_return_pct numeric;
  v_max_dd_pct numeric;
  v_coverage_pct numeric;
  v_gap_minutes numeric;
  v_windows jsonb := '[]'::jsonb;
  v_recent_pct numeric;
  v_previous_pct numeric;
  v_recent_ticks bigint := 0;
  v_previous_ticks bigint := 0;
  v_recent_closes bigint := 0;
  v_previous_closes bigint := 0;
  v_recent_coverage numeric := 0;
  v_previous_coverage numeric := 0;
  v_reason text := 'INSUFFICIENT_EVIDENCE';
  v_attention boolean := false;
  v_tagged bigint;
  v_untagged bigint;
  v_versions integer;
  v_latest_version text;
  v_version_status text;
  v_fresh boolean;
BEGIN
  IF v_owner IS NULL THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  IF p_run_id IS NULL THEN RAISE EXCEPTION 'INVALID_RUN_ID'; END IF;
  SELECT * INTO v_run FROM public.veto_chart_paper_agents
  WHERE id=p_run_id AND
    (public_observer OR (owner_user_id=v_owner AND NOT public_observer));
  IF NOT FOUND THEN RAISE EXCEPTION 'PAPER_RUN_NOT_FOUND'; END IF;

  v_fresh := v_run.last_observed_at IS NOT NULL
    AND v_run.last_observed_at<=v_now+interval '5 seconds'
    AND v_run.last_observed_at>=v_now-interval '5 minutes';
  -- These are 24-hour, non-overlapping windows ending at the SAME UTC time.
  FOR v_boundary IN SELECT v_now UNION ALL SELECT v_now-interval '24 hours'
    ORDER BY 1 DESC
  LOOP
    v_finish := v_boundary;
    v_start := v_finish-interval '24 hours';
    WITH ordered AS (
      SELECT t.slot,t.equity_usd,
        lag(t.slot) over(order by t.slot) prior_slot,
        greatest(v_run.initial_usd,
          max(t.equity_usd) over(order by t.slot
            rows between unbounded preceding and current row)) AS running_high
      FROM public.veto_chart_paper_ticks t
      WHERE t.run_id=p_run_id AND t.slot>=v_start AND t.slot<v_finish
    )
    SELECT count(*),min(slot),max(slot),
      (array_agg(equity_usd ORDER BY slot ASC))[1],
      (array_agg(equity_usd ORDER BY slot DESC))[1],
      coalesce(max(
        greatest(0,(running_high-equity_usd)/nullif(running_high,0)*100)
      ),0),
      coalesce(max(greatest(0,
        pg_catalog.date_part('epoch',slot-prior_slot)/60-1
      )),0)
    INTO v_ticks,v_first,v_last,v_first_equity,v_last_equity,
      v_max_dd_pct,v_gap_minutes
    FROM ordered;

    SELECT count(*) INTO v_closes FROM public.veto_chart_paper_fills f
      WHERE f.run_id=p_run_id AND f.action='CLOSE'
        AND f.slot>=v_start AND f.slot<v_finish;
    v_return_pct := CASE WHEN v_first_equity>0 AND v_last_equity IS NOT NULL
      THEN round((v_last_equity/v_first_equity-1)*100,3) ELSE NULL END;
    -- Coverage is measured against the full requested wall-clock 24 hours,
    -- not just the elapsed hours since the first tick.
    v_coverage_pct := round(100*v_ticks::numeric/1440,2);
    v_windows := v_windows || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'label',CASE WHEN v_boundary=v_now THEN 'LATEST_24H' ELSE 'PRIOR_24H' END,
        'start_at',v_start,'end_at',v_finish,
        'first_observed_at',v_first,'last_observed_at',v_last,
        'observed_ticks',v_ticks,'coverage_pct',v_coverage_pct,
        'closed_trades',v_closes,
        'first_equity',v_first_equity,'last_equity',v_last_equity,
        'return_pct',v_return_pct,
        'max_drawdown_pct',round(v_max_dd_pct,3),
        'largest_missing_minutes',round(v_gap_minutes,1)
      )
    );
    IF v_boundary=v_now THEN
      v_recent_pct:=v_return_pct;v_recent_ticks:=v_ticks;
      v_recent_closes:=v_closes;v_recent_coverage:=v_coverage_pct;
    ELSE
      v_previous_pct:=v_return_pct;v_previous_ticks:=v_ticks;
      v_previous_closes:=v_closes;v_previous_coverage:=v_coverage_pct;
    END IF;
  END LOOP;

  -- The evaluator's SOURCE fingerprint may now appear in tick reasons as
  -- PV:<12-lowercase-hex>. All historic records lacking this remain untagged.
  SELECT count(*) FILTER (WHERE tag IS NOT NULL),
    count(*) FILTER (WHERE tag IS NULL),
    count(DISTINCT tag)
  INTO v_tagged,v_untagged,v_versions
  FROM (
    SELECT pg_catalog.substring(t.reason FROM 'PV:([0-9a-f]{12})') tag
    FROM public.veto_chart_paper_ticks t
    WHERE t.run_id=p_run_id AND t.slot>=v_now-interval '48 hours'
      AND t.slot<v_now
  ) version_scan;

  SELECT pg_catalog.substring(t.reason FROM 'PV:([0-9a-f]{12})')
  INTO v_latest_version
  FROM public.veto_chart_paper_ticks t
  WHERE t.run_id=p_run_id ORDER BY t.slot DESC LIMIT 1;
  v_version_status := CASE
    WHEN v_tagged=0 THEN 'UNATTESTED_HISTORY'
    WHEN v_versions>1 THEN 'MULTIPLE_EVALUATOR_VERSIONS'
    WHEN v_untagged>0 THEN 'PARTIALLY_TAGGED_HISTORY'
    ELSE 'SINGLE_EVALUATOR_SOURCE_TAG' END;

  -- An alert is a surveillance REVIEW flag, not statistically proven drift.
  -- The declared rule deliberately requires all four conditions before
  -- interpreting poorer 24-hour P&L as a potential degradation.
  v_reason := CASE
    WHEN NOT v_fresh THEN 'STALE_MARKET_OBSERVATIONS'
    WHEN v_recent_coverage<95 OR v_previous_coverage<95 THEN 'INCOMPLETE_MINUTE_HISTORY'
    WHEN v_version_status='MULTIPLE_EVALUATOR_VERSIONS'
      THEN 'EVALUATOR_VERSION_CHANGE'
    WHEN v_recent_closes<10 OR v_previous_closes<10
      THEN 'INSUFFICIENT_CLOSED_TRADES'
    WHEN v_recent_pct IS NULL OR v_previous_pct IS NULL
      THEN 'INSUFFICIENT_EQUITY_EVIDENCE'
    WHEN v_recent_pct<0 AND v_recent_pct<=v_previous_pct-1
      THEN 'POTENTIAL_PERFORMANCE_DEGRADATION'
    ELSE 'NO_PRELIMINARY_ALERT' END;
  v_attention := v_reason NOT IN
    ('NO_PRELIMINARY_ALERT','INSUFFICIENT_CLOSED_TRADES',
     'INSUFFICIENT_EQUITY_EVIDENCE');

  RETURN pg_catalog.jsonb_build_object(
    'schema_version',1,'mode','PAPER_RESEARCH_SURVEILLANCE',
    'run_id',v_run.id,'public_observer',v_run.public_observer,
    'strategy',v_run.strategy,'symbol',v_run.symbol,
    'as_of',v_now,'fresh',v_fresh,
    'windows',v_windows,'review_reason',v_reason,
    'needs_review',v_attention,
    'evaluator_source_version',v_latest_version,
    'evaluator_source_version_status',v_version_status,
    'versioned_ticks_48h',v_tagged,
    'unversioned_ticks_48h',v_untagged,
    'distinct_evaluator_versions_48h',v_versions,
    'execution_risk_policy_version','NOT_ATTESTED',
    'historical_strategy_changes_verified',false,
    'eligible_for_real_trading',false,
    'statistical_significance_verified',false,
    'disclosures',pg_catalog.jsonb_build_array(
      'Historical executions are simulated, not real orders',
      'Two fixed 24h time windows are screening evidence, not statistical proof',
      'Version marker fingerprints the evaluation source, not the SQL execution/risk rules',
      'Pre-V116 observations cannot be assigned a verified source version retroactively',
      'No independent immutable external audit or controlled production experiment'
    )
  );
END
$function$;
REVOKE ALL ON FUNCTION public.veto_chart_paper_surveillance(uuid)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.veto_chart_paper_surveillance(uuid)
  TO authenticated;
COMMENT ON FUNCTION public.veto_chart_paper_surveillance(uuid)
  IS 'V116 owner-checked read-only monitoring; screening alerts and limited source provenance, no real execution.';
