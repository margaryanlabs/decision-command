-- Keep the Railway login role aligned with the runtime RLS boundary.
-- The production worker connects as veto_worker while public projection policies
-- intentionally authorize the NOLOGIN veto_intelligence_runtime role.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'veto_worker')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'veto_intelligence_runtime') THEN
    GRANT veto_intelligence_runtime TO veto_worker;
  END IF;
END
$$;
