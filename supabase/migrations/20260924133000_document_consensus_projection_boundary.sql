-- Reviewed public market-consensus projection. SECURITY DEFINER is intentional:
-- the private worker source has RLS and no anon/authenticated SELECT grant.
-- The projection is limited to non-user multimodel consensus evidence.
revoke all on table public.veto_multimodel_consensus_latest from public;
grant select on table public.veto_multimodel_consensus_latest to anon, authenticated, service_role;
comment on view public.veto_multimodel_consensus_latest is
  'PUBLIC_PROJECTION_REVIEWED: SECURITY DEFINER intentionally exposes only non-user multimodel consensus evidence from a worker-only RLS source. Do not add portfolio, credential, execution, operator, or user fields.';
