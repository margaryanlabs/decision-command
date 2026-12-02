-- Applied after the reviewed Paper schema in the same rollout transaction.
-- Billing membership is the only entitlement source. Owner RLS still applies.
CREATE FUNCTION public.vc_helix_has_paper_access()
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.vc_billing_memberships membership
    WHERE membership.user_id = (SELECT auth.uid())
      AND membership.plan_code = 'HELIX'
      AND membership.status IN ('active', 'cancel_at_period_end')
      AND membership.active_from <= statement_timestamp()
      AND membership.active_until > statement_timestamp()
  );
$$;

REVOKE ALL ON FUNCTION public.vc_helix_has_paper_access() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vc_helix_has_paper_access() TO authenticated;

DO $$
DECLARE
  paper_table text;
BEGIN
  FOREACH paper_table IN ARRAY ARRAY[
    'vc_helix_paper_runs', 'vc_helix_paper_ticks', 'vc_helix_operator_actions',
    'vc_helix_paper_funding_events', 'vc_helix_paper_risk_drafts', 'vc_helix_paper_risk_snapshots'
  ] LOOP
    EXECUTE format(
      'CREATE POLICY vc_helix_paid_paper_access ON public.%I AS RESTRICTIVE FOR ALL TO authenticated
       USING ((SELECT public.vc_helix_has_paper_access()))
       WITH CHECK ((SELECT public.vc_helix_has_paper_access()))', paper_table
    );
  END LOOP;
END $$;

-- Serialize new runs and entries with refunds. Marks, funding and protective
-- closes for an existing position remain available to the service role.
CREATE FUNCTION vc_helix_private.require_paper_membership()
RETURNS trigger LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NOT (NEW.status = 'RUNNING' AND OLD.status <> 'RUNNING')
       AND (jsonb_typeof(NEW.state_jsonb->'open') IS DISTINCT FROM 'object'
            OR jsonb_typeof(OLD.state_jsonb->'open') IS NOT DISTINCT FROM 'object') THEN
      RETURN NEW;
    END IF;
  END IF;

  PERFORM 1 FROM public.vc_billing_memberships membership
  WHERE membership.user_id = NEW.owner_user_id
    AND membership.plan_code = 'HELIX'
    AND membership.status IN ('active', 'cancel_at_period_end')
    AND membership.active_from <= clock_timestamp()
    AND membership.active_until > clock_timestamp()
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'HELIX_PAPER_MEMBERSHIP_REQUIRED';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION vc_helix_private.require_paper_membership()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION vc_helix_private.require_paper_membership() TO service_role;

CREATE TRIGGER vc_helix_paper_membership_required
BEFORE INSERT OR UPDATE OF status, state_jsonb ON public.vc_helix_paper_runs
FOR EACH ROW EXECUTE FUNCTION vc_helix_private.require_paper_membership();

REVOKE UPDATE, DELETE, TRUNCATE, TRIGGER ON TABLE public.vc_helix_operator_actions,
  public.vc_helix_paper_funding_events, public.vc_helix_paper_risk_snapshots FROM service_role;

-- The existing worker locks its bound risk snapshot FOR SHARE. PostgreSQL
-- requires UPDATE on one column to take that lock. Reject actual updates.
GRANT UPDATE (run_id) ON public.vc_helix_paper_risk_snapshots TO service_role;
CREATE FUNCTION vc_helix_private.reject_risk_snapshot_update()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'HELIX_RISK_SNAPSHOT_IMMUTABLE';
END;
$$;
REVOKE ALL ON FUNCTION vc_helix_private.reject_risk_snapshot_update()
  FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER vc_helix_risk_snapshot_immutable
BEFORE UPDATE ON public.vc_helix_paper_risk_snapshots
FOR EACH ROW EXECUTE FUNCTION vc_helix_private.reject_risk_snapshot_update();
