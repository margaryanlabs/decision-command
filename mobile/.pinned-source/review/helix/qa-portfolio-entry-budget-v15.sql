-- Charts release QA only. Adds no production migration and enables no entries.
BEGIN;

CREATE SCHEMA IF NOT EXISTS vc_helix_private;
REVOKE ALL ON SCHEMA vc_helix_private FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA vc_helix_private TO service_role;

CREATE TABLE IF NOT EXISTS vc_helix_private.paper_portfolio_budgets (
  owner_user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  entries_enabled boolean NOT NULL DEFAULT false,
  max_open_positions integer NOT NULL CHECK (max_open_positions BETWEEN 1 AND 3),
  max_allocated_usd numeric(16,6) NOT NULL CHECK (max_allocated_usd BETWEEN 20 AND 25000),
  max_modeled_stop_risk_usd numeric(16,6) NOT NULL CHECK (max_modeled_stop_risk_usd > 0 AND max_modeled_stop_risk_usd <= 250),
  ledger_revision bigint NOT NULL DEFAULT 0 CHECK (ledger_revision >= 0)
);

ALTER TABLE vc_helix_private.paper_portfolio_budgets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE vc_helix_private.paper_portfolio_budgets FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, UPDATE (ledger_revision) ON TABLE vc_helix_private.paper_portfolio_budgets TO service_role;

CREATE OR REPLACE FUNCTION vc_helix_private.paper_position_budget(p_position jsonb)
RETURNS TABLE (allocated_usd numeric, stop_risk_usd numeric)
LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_entry numeric;
  v_stop numeric;
  v_quantity numeric;
BEGIN
  IF pg_catalog.jsonb_typeof(p_position->'entry') IS DISTINCT FROM 'number' OR
     pg_catalog.jsonb_typeof(p_position->'stop') IS DISTINCT FROM 'number' OR
     pg_catalog.jsonb_typeof(p_position->'quantity') IS DISTINCT FROM 'number' THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'HELIX_PORTFOLIO_POSITION_INVALID';
  END IF;
  v_entry := (p_position->>'entry')::numeric;
  v_stop := (p_position->>'stop')::numeric;
  v_quantity := (p_position->>'quantity')::numeric;
  IF v_entry <= 0 OR v_stop <= 0 OR v_quantity <= 0 THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'HELIX_PORTFOLIO_POSITION_INVALID';
  END IF;

  -- Same modeled stop buffer as the existing per-run financial gate.
  allocated_usd := v_entry * v_quantity;
  stop_risk_usd := pg_catalog.abs(v_entry - v_stop) * v_quantity + allocated_usd * 0.002;
  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION vc_helix_private.enforce_paper_portfolio_budget()
RETURNS trigger
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_old_position jsonb;
  v_new_position jsonb := NULLIF(NEW.state_jsonb->'open', 'null'::jsonb);
  v_expected_action text;
  v_budget vc_helix_private.paper_portfolio_budgets%ROWTYPE;
  v_open_count bigint;
  v_existing_allocated numeric;
  v_existing_risk numeric;
  v_candidate_allocated numeric;
  v_candidate_risk numeric;
BEGIN
  IF NOT (NEW.state_jsonb ? 'open') OR
     (v_new_position IS NOT NULL AND pg_catalog.jsonb_typeof(v_new_position) <> 'object') THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'HELIX_PORTFOLIO_POSITION_INVALID';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF v_new_position IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'HELIX_PORTFOLIO_RUN_MUST_START_FLAT';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.owner_user_id IS DISTINCT FROM OLD.owner_user_id OR
     NEW.symbol IS DISTINCT FROM OLD.symbol THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'HELIX_PORTFOLIO_RUN_IDENTITY_IMMUTABLE';
  END IF;

  v_old_position := NULLIF(OLD.state_jsonb->'open', 'null'::jsonb);
  -- Funding can change only the funding amount on a carried position. Keep
  -- the original size, stop, cost and identity reserved across marks or halts.
  IF v_old_position IS NOT NULL AND v_new_position IS NOT NULL THEN
    IF (v_old_position - 'fundingUsd') IS DISTINCT FROM (v_new_position - 'fundingUsd') THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'HELIX_PORTFOLIO_POSITION_IMMUTABLE';
    END IF;
    RETURN NEW;
  END IF;
  IF v_old_position IS NULL AND v_new_position IS NULL THEN
    RETURN NEW;
  END IF;

  v_expected_action := CASE WHEN v_new_position IS NULL THEN 'CLOSE' ELSE 'OPEN' END;
  IF NEW.sequence <> OLD.sequence + 1 OR NOT EXISTS (
    SELECT 1
    FROM public.vc_helix_paper_ticks tick
    WHERE tick.run_id = OLD.id AND tick.ordinal = NEW.sequence
      AND tick.event_jsonb->>'action' = v_expected_action
      AND tick.state_after_jsonb = NEW.state_jsonb
      AND tick.chain_hash = NEW.chain_hash
      AND tick.captured_at = NEW.last_capture_at
      AND tick.exchange_at = NEW.last_exchange_at
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'HELIX_PORTFOLIO_RECEIPT_REQUIRED';
  END IF;

  -- Lock order is run row, then budget row. Sibling runs are only read.
  -- This is a write as well as a lock: a stale repeatable-read transaction
  -- must abort on the version change instead of admitting against an old snapshot.
  UPDATE vc_helix_private.paper_portfolio_budgets
  SET ledger_revision = ledger_revision + 1
  WHERE owner_user_id = NEW.owner_user_id
  RETURNING * INTO v_budget;

  -- A close must remain available with a disabled, missing or exceeded cap.
  IF v_new_position IS NULL THEN
    RETURN NEW;
  END IF;
  IF v_budget.entries_enabled IS DISTINCT FROM true THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'HELIX_PORTFOLIO_BUDGET_NOT_ENABLED';
  END IF;

  SELECT pg_catalog.count(*), COALESCE(pg_catalog.sum(cost.allocated_usd), 0),
         COALESCE(pg_catalog.sum(cost.stop_risk_usd), 0)
    INTO v_open_count, v_existing_allocated, v_existing_risk
  FROM public.vc_helix_paper_runs sibling
  CROSS JOIN LATERAL vc_helix_private.paper_position_budget(sibling.state_jsonb->'open') cost
  WHERE sibling.owner_user_id = NEW.owner_user_id AND sibling.id <> NEW.id
    AND (sibling.state_jsonb->'open') IS DISTINCT FROM 'null'::jsonb;

  SELECT cost.allocated_usd, cost.stop_risk_usd
    INTO v_candidate_allocated, v_candidate_risk
  FROM vc_helix_private.paper_position_budget(v_new_position) cost;

  IF v_open_count >= v_budget.max_open_positions OR
     v_existing_allocated + v_candidate_allocated > v_budget.max_allocated_usd OR
     v_existing_risk + v_candidate_risk > v_budget.max_modeled_stop_risk_usd THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'HELIX_PORTFOLIO_BUDGET_EXCEEDED';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION vc_helix_private.paper_position_budget(jsonb),
  vc_helix_private.enforce_paper_portfolio_budget()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION vc_helix_private.paper_position_budget(jsonb),
  vc_helix_private.enforce_paper_portfolio_budget() TO service_role;

-- Keep the ledger non-destructive even in projects that grant broad
-- default table privileges to the service role.
REVOKE DELETE, TRUNCATE, TRIGGER ON TABLE public.vc_helix_paper_runs FROM service_role;
REVOKE UPDATE, DELETE, TRUNCATE, TRIGGER ON TABLE public.vc_helix_paper_ticks FROM service_role;

DROP TRIGGER IF EXISTS vc_helix_paper_portfolio_budget_v15 ON public.vc_helix_paper_runs;
CREATE TRIGGER vc_helix_paper_portfolio_budget_v15
BEFORE INSERT OR UPDATE ON public.vc_helix_paper_runs
FOR EACH ROW EXECUTE FUNCTION vc_helix_private.enforce_paper_portfolio_budget();

COMMIT;
