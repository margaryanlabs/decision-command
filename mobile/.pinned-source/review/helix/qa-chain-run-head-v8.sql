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
    IF tick.ordinal<>v_next OR tick.prev_chain_hash<>v_hash OR
       (v_last_at IS NOT NULL AND tick.captured_at<=v_last_at)
    THEN
      RETURN pg_catalog.jsonb_build_object('state','BROKEN_SEQUENCE',
        'first_bad_ordinal',tick.ordinal,'checked',v_next-1);
    END IF;
    v_expected_hash:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
      v_hash||':'||tick.source_sha256||':'||tick.ordinal::text||':'||
      tick.captured_at::text||':'||tick.event_jsonb::text||':'||
      tick.state_after_jsonb::text,'UTF8')),'hex');
    IF v_expected_hash<>tick.chain_hash OR
       tick.event_jsonb->>'mode'<>'FORWARD_PAPER_ONLY' OR
       tick.event_jsonb->>'protocol'<>'HELIX_PAPER_V1' OR
       (tick.state_after_jsonb->>'sequence')::bigint<>tick.ordinal
    THEN
      RETURN pg_catalog.jsonb_build_object('state','BROKEN_HASH_OR_PROTOCOL',
        'first_bad_ordinal',tick.ordinal,'checked',v_next-1);
    END IF;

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
         tick.event_jsonb->>'eventId'<>f.event_id OR
         tick.event_jsonb->>'actualAccountCashflow'<>'false' OR
         (tick.event_jsonb->>'fundingRate')::numeric<>f.funding_rate OR
         (tick.event_jsonb->>'markPrice')::numeric<>f.mark_price OR
         (tick.event_jsonb->>'quantity')::numeric<>f.position_quantity OR
         (tick.event_jsonb->>'modeledCashflowUsd')::numeric<>
           f.modeled_cashflow_usd OR
         (tick.state_after_jsonb->>'lastFundingAt')::bigint<>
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
