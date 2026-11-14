-- VETO CHARTS V182: RELEASE PRECHECK — SELECT ONLY.
-- Consumer Charts LABS2. Never execute any CREATE, GRANT, UPDATE or DELETE.
-- Used as staging baseline before evaluating V180 proposed function rewrites.
WITH ids AS (
 SELECT pg_catalog.to_regprocedure(
  'public.veto_chart_paper_control(text,uuid,text,text,text,numeric)')::oid AS control_id,
  pg_catalog.to_regprocedure(
  'public.veto_chart_paper_worker_list()')::oid AS list_id,
  pg_catalog.to_regprocedure(
  'public.veto_chart_paper_worker_record(uuid,numeric,timestamp with time zone,text,text)')::oid AS record_id
), rights AS (
 SELECT control_id IS NOT NULL AND list_id IS NOT NULL
      AND record_id IS NOT NULL AS required_rpcs_exist,
  NOT (pg_catalog.has_function_privilege('anon',control_id,'EXECUTE')
      OR pg_catalog.has_function_privilege('anon',list_id,'EXECUTE')
      OR pg_catalog.has_function_privilege('anon',record_id,'EXECUTE')
      OR pg_catalog.has_function_privilege('authenticated',list_id,'EXECUTE')
      OR pg_catalog.has_function_privilege('authenticated',record_id,'EXECUTE'))
    AND pg_catalog.has_function_privilege('authenticated',control_id,'EXECUTE')
    AND pg_catalog.has_function_privilege('service_role',list_id,'EXECUTE')
    AND pg_catalog.has_function_privilege('service_role',record_id,'EXECUTE')
    AS worker_function_grants_safe,
  NOT(pg_catalog.has_table_privilege('authenticated',
     'public.veto_chart_paper_agents','INSERT')
     OR pg_catalog.has_table_privilege('authenticated',
     'public.veto_chart_paper_fills','INSERT')
     OR pg_catalog.has_table_privilege('authenticated',
     'public.vc_billing_memberships','UPDATE')
     OR pg_catalog.has_table_privilege('authenticated',
     'public.vc_entitlements','UPDATE'))
    AS owner_ledger_write_grants_safe
 FROM ids
), owner_summary AS (
 SELECT count(*)::bigint AS private_runs,
        count(DISTINCT owner_user_id)::bigint AS private_owners
 FROM public.veto_chart_paper_agents
 WHERE public_observer IS FALSE
)
SELECT rights.*,
 owners.private_runs,owners.private_owners,
 (SELECT count(*) FROM public.veto_chart_paper_agents
   WHERE public_observer IS TRUE AND status='RISK_HALTED'
      AND qty>0) AS public_halted_open_positions
FROM rights CROSS JOIN owner_summary AS owners;
