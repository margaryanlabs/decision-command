-- VETO Charts V115: full-run paper evidence and stable cursor pagination.
-- Existing fills and ticks are already durable server-side. This RPC reads
-- their complete currently-retained history; it does NOT change trading logic.
-- Read-only; personal runs are owner-only, public runs require sign-in here.
-- Cursor uses UNIQUE (run_id, slot), so concurrent new fills cannot shift pages.
CREATE OR REPLACE FUNCTION public.veto_chart_paper_evidence(
  p_run_id uuid,
  p_before timestamptz DEFAULT NULL,
  p_page_limit integer DEFAULT 40
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_run public.veto_chart_paper_agents%ROWTYPE;
  v_tick_count bigint := 0;
  v_first_tick timestamptz;
  v_last_tick timestamptz;
  v_max_dd numeric := 0;
  v_largest_gap numeric := 0;
  v_expected_minutes numeric := 0;
  v_coverage numeric;
  v_close_count bigint := 0;
  v_win_count bigint := 0;
  v_fill_count bigint := 0;
  v_fees numeric := 0;
  v_net_closed numeric := 0;
  v_gross_wins numeric := 0;
  v_gross_losses numeric := 0;
  v_first_fill timestamptz;
  v_last_fill timestamptz;
  v_win_rate numeric;
  v_profit_factor numeric;
  v_page jsonb := '[]'::jsonb;
  v_chart jsonb := '[]'::jsonb;
  v_oldest_slot timestamptz;
  v_has_more boolean := false;
  v_observed_days numeric := 0;
  v_feed_fresh boolean := false;
  v_sample_minimums boolean := false;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'SIGN_IN_REQUIRED';
  END IF;
  IF p_run_id IS NULL OR p_page_limit IS NULL
     OR p_page_limit < 1 OR p_page_limit > 60 THEN
    RAISE EXCEPTION 'INVALID_EVIDENCE_REQUEST';
  END IF;

  SELECT * INTO v_run
  FROM public.veto_chart_paper_agents
  WHERE id=p_run_id AND
    (public_observer=true OR (owner_user_id=v_user AND public_observer=false));
  IF NOT FOUND THEN
    -- Same error for unknown and unauthorized run identifiers.
    RAISE EXCEPTION 'PAPER_RUN_NOT_FOUND';
  END IF;

  SELECT count(*),count(*) FILTER (WHERE action='CLOSE'),
    count(*) FILTER (WHERE action='CLOSE' AND pnl_usd>0),
    coalesce(sum(fee_usd),0),
    coalesce(sum(pnl_usd) FILTER (WHERE action='CLOSE'),0),
    coalesce(sum(pnl_usd) FILTER (WHERE action='CLOSE' AND pnl_usd>0),0),
    coalesce(-sum(pnl_usd) FILTER (WHERE action='CLOSE' AND pnl_usd<0),0),
    min(slot),max(slot)
  INTO v_fill_count,v_close_count,v_win_count,v_fees,v_net_closed,
    v_gross_wins,v_gross_losses,v_first_fill,v_last_fill
  FROM public.veto_chart_paper_fills
  WHERE run_id=p_run_id;

  IF v_close_count>0 THEN
    v_win_rate := round(100*v_win_count::numeric/v_close_count,2);
  END IF;
  IF v_gross_losses>0 THEN
    v_profit_factor := round(v_gross_wins/v_gross_losses,3);
  END IF;

  WITH observed AS (
    SELECT slot,equity_usd,
      lag(slot) OVER (ORDER BY slot) AS previous_slot,
      greatest(v_run.initial_usd,
        max(equity_usd) OVER (
          ORDER BY slot ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)
      ) AS running_peak
    FROM public.veto_chart_paper_ticks
    WHERE run_id=p_run_id
  )
  SELECT count(*),min(slot),max(slot),
    coalesce(max(
      greatest(0,(running_peak-equity_usd)/
        nullif(running_peak,0)*100)
    ),0),
    coalesce(max(greatest(
      0,pg_catalog.date_part('epoch', slot-previous_slot)/60-1
    )),0)
  INTO v_tick_count,v_first_tick,v_last_tick,v_max_dd,v_largest_gap
  FROM observed;

  IF v_tick_count>0 THEN
    v_expected_minutes := 1+floor(
      pg_catalog.date_part('epoch', v_last_tick-v_first_tick)/60
    );
    v_coverage := round(100*v_tick_count::numeric/
      nullif(v_expected_minutes,0),2);
    v_observed_days := round((pg_catalog.date_part('epoch',
      v_last_tick-v_first_tick)/86400)::numeric,3);
  END IF;
  v_feed_fresh := v_run.last_observed_at IS NOT NULL
    AND v_run.last_observed_at<=pg_catalog.clock_timestamp()+interval '5 seconds'
    AND v_run.last_observed_at>=pg_catalog.clock_timestamp()-interval '5 minutes';
  -- Screening minimums do NOT grant access to real money or prove alpha.
  v_sample_minimums := v_observed_days>=30
    AND v_close_count>=100
    AND coalesce(v_coverage,0)>=95
    AND v_feed_fresh
    AND v_run.status='RUNNING';

  -- Whole-run downsampled equity for the browser (<=~122 points).
  WITH ordered AS (
    SELECT slot,equity_usd,
      row_number() OVER (ORDER BY slot) AS rn,
      count(*) OVER () AS total
    FROM public.veto_chart_paper_ticks
    WHERE run_id=p_run_id
  )
  SELECT coalesce(pg_catalog.jsonb_agg(
    pg_catalog.jsonb_build_object('at',slot,'equity',equity_usd)
    ORDER BY slot
  ),'[]'::jsonb)
  INTO v_chart
  FROM ordered
  WHERE rn=1 OR rn=total OR
    mod(rn, greatest(1,ceil(total::numeric/120)::integer))=0;

  -- Stable pages of ALL retained executions, not only the previous
  -- last-60 excerpt from veto_chart_paper_view_run.
  WITH batch AS (
    SELECT id,slot,action,symbol,strategy,modeled_price,market_price,
      notional_usd,fee_usd,pnl_usd,reason,recorded_at,observed_at
    FROM public.veto_chart_paper_fills
    WHERE run_id=p_run_id
      AND (p_before IS NULL OR slot<p_before)
    ORDER BY slot DESC LIMIT p_page_limit
  )
  SELECT coalesce(pg_catalog.jsonb_agg(to_jsonb(batch)
    ORDER BY slot DESC),'[]'::jsonb),min(slot)
  INTO v_page,v_oldest_slot FROM batch;

  IF v_oldest_slot IS NOT NULL THEN
    SELECT exists(
      SELECT 1 FROM public.veto_chart_paper_fills
      WHERE run_id=p_run_id AND slot<v_oldest_slot
    ) INTO v_has_more;
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'schema_version',1,
    'mode','FORWARD_PAPER_EVIDENCE',
    'public_observer',v_run.public_observer,
    'id',v_run.id,
    'symbol',v_run.symbol,
    'strategy',v_run.strategy,
    'status',v_run.status,
    'created_at',v_run.created_at,
    'last_observed_at',v_run.last_observed_at,
    'initial_usd',v_run.initial_usd,
    'equity_usd',v_run.cash_usd+v_run.qty*coalesce(v_run.last_price,0),
    'realized_usd',v_run.realized_usd,
    'fees_usd',v_fees,
    'full_fill_count',v_fill_count,
    'full_closed_count',v_close_count,
    'full_profitable_closed_count',v_win_count,
    'closed_pnl_usd',v_net_closed,
    'closed_win_rate_pct',v_win_rate,
    'closed_profit_factor',v_profit_factor,
    'first_fill_at',v_first_fill,
    'last_fill_at',v_last_fill,
    'tick_count',v_tick_count,
    'observed_since',v_first_tick,
    'observed_until',v_last_tick,
    'observed_days',v_observed_days,
    'minute_coverage_pct',v_coverage,
    'largest_gap_minutes',round(v_largest_gap,2),
    'max_observed_drawdown_pct',round(v_max_dd,3),
    'feed_fresh',v_feed_fresh,
    'forward_sample_minimums_met',v_sample_minimums,
    'sample_thresholds',pg_catalog.jsonb_build_object(
      'min_days',30,'min_closed_trades',100,
      'min_minute_coverage_pct',95,'feed_max_age_minutes',5
    ),
    'eligible_for_real_trading',false,
    'independent_performance_proof',false,
    'evidence_limitations',pg_catalog.jsonb_build_array(
      'Simulated paper fills, not executed on an exchange',
      'No external tamper-evident audit/immutable archival',
      'Funding, order queue and actual venue slippage are not proven',
      'Sample thresholds are descriptive, not a live-trading licence'
    ),
    'equity_samples',v_chart,
    'fills',v_page,
    'has_more',v_has_more,
    'next_before',CASE WHEN v_has_more THEN v_oldest_slot ELSE NULL END
  );
END
$function$;
REVOKE ALL ON FUNCTION public.veto_chart_paper_evidence(uuid,timestamptz,integer)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.veto_chart_paper_evidence(uuid,timestamptz,integer)
  TO authenticated;
COMMENT ON FUNCTION public.veto_chart_paper_evidence(uuid,timestamptz,integer)
  IS 'V115 read-only cursor-paginated owner/public paper evidence. Auth required, never real trades.';
