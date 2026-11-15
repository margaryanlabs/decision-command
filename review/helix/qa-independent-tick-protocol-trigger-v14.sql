-- HELIX / Charts RELEASE QA ONLY / V14 durable null-safe tick insertion.
-- Run on isolated Charts QA only. Never add to production migration folder.
-- Independent table trigger remains effective when adjacent research chats
-- CREATE OR REPLACE the financial/owner-bound Paper commit SQL function.
-- Event/source fields are not exchange attestations. No external writes.
CREATE OR REPLACE FUNCTION public.vc_helix_qa_assert_tick_protocol_v14()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  v_owner uuid;
  v_symbol text;
  v_action text;
BEGIN
  SELECT owner_user_id,symbol INTO v_owner,v_symbol
  FROM public.vc_helix_paper_runs WHERE id=NEW.run_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'HELIX_QA_TICK_UNKNOWN_RUN'; END IF;
  IF pg_catalog.jsonb_typeof(NEW.event_jsonb) IS DISTINCT FROM 'object' OR
     NEW.event_jsonb->>'mode' IS DISTINCT FROM 'FORWARD_PAPER_ONLY' OR
     NEW.event_jsonb->>'protocol' IS DISTINCT FROM 'HELIX_PAPER_V1'
  THEN RAISE EXCEPTION 'HELIX_QA_TICK_PROTOCOL_NULL_OR_MISMATCH'; END IF;
  v_action:=NEW.event_jsonb->>'action';
  IF v_action IS NULL OR v_action NOT IN
    ('WAIT','OPEN','CLOSE','MARK','RISK_HALT','MODELED_FUNDING')
  THEN RAISE EXCEPTION 'HELIX_QA_TICK_ACTION_REQUIRED'; END IF;
  IF pg_catalog.jsonb_typeof(NEW.state_after_jsonb) IS DISTINCT FROM 'object' OR
     NEW.state_after_jsonb->>'runId' IS DISTINCT FROM NEW.run_id::text OR
     NEW.state_after_jsonb->>'ownerId' IS DISTINCT FROM v_owner::text OR
     NEW.state_after_jsonb->>'symbol' IS DISTINCT FROM v_symbol OR
     NEW.state_after_jsonb->>'source' IS DISTINCT FROM
       'BINANCE_USDM_CAPTURED_BOOK' OR
     NEW.state_after_jsonb->>'status' IS NULL OR
     NEW.state_after_jsonb->>'status' NOT IN
       ('RUNNING','PAUSED','RISK_HALTED') OR
     (NEW.state_after_jsonb->>'sequence')::bigint IS DISTINCT FROM NEW.ordinal OR
     (NEW.state_after_jsonb->>'lastTickAt')::bigint IS NULL
  THEN RAISE EXCEPTION 'HELIX_QA_TICK_STATE_IDENTITY_OR_SEQUENCE_INVALID'; END IF;
  -- Unlike a market tick, settled funding uses a historical exchange
  -- settlement clock; it must NOT update the last market observation time.
  IF v_action<>'MODELED_FUNDING' AND
     (NEW.state_after_jsonb->>'lastTickAt')::bigint IS DISTINCT FROM
       (extract(epoch FROM NEW.captured_at)*1000)::bigint
  THEN RAISE EXCEPTION 'HELIX_QA_TICK_MARKET_CAPTURE_CLOCK_INVALID'; END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.vc_helix_qa_assert_tick_protocol_v14()
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vc_helix_qa_assert_tick_protocol_v14()
 TO service_role;
DROP TRIGGER IF EXISTS vc_helix_tick_protocol_insertion_v14
  ON public.vc_helix_paper_ticks;
CREATE TRIGGER vc_helix_tick_protocol_insertion_v14
 BEFORE INSERT ON public.vc_helix_paper_ticks
 FOR EACH ROW EXECUTE FUNCTION public.vc_helix_qa_assert_tick_protocol_v14();
