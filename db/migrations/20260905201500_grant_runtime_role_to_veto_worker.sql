-- Ensure the canonical VETO worker inherits the bounded runtime privileges used by
-- public projections and other production-safe write paths.
--
-- This mirrors the live production repair and keeps fresh environments / restores
-- from regressing into RLS failures when policies target veto_intelligence_runtime.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'veto_worker')
     and exists (select 1 from pg_roles where rolname = 'veto_intelligence_runtime') then
    grant veto_intelligence_runtime to veto_worker;
  end if;
end
$$;
