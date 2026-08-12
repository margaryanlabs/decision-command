-- VETO Intelligence V38: dedicated Railway runtime role and projection access.
--
-- The role password is intentionally managed out-of-band by the deployment
-- platform. A fresh environment receives a NOLOGIN role until credentials are
-- provisioned securely.

do $migration$
begin
  if not exists (
    select 1 from pg_roles where rolname = 'veto_intelligence_runtime'
  ) then
    create role veto_intelligence_runtime
      nologin nosuperuser nocreatedb nocreaterole noreplication nobypassrls
      connection limit 48;
  else
    alter role veto_intelligence_runtime connection limit 48;
  end if;
end
$migration$;

grant connect on database postgres to veto_intelligence_runtime;
grant usage on schema veto to veto_intelligence_runtime;
grant select, insert, update, delete on all tables in schema veto
  to veto_intelligence_runtime;
grant usage, select on all sequences in schema veto
  to veto_intelligence_runtime;
grant execute on all functions in schema veto
  to veto_intelligence_runtime;

alter default privileges for role postgres in schema veto
  grant select, insert, update, delete on tables to veto_intelligence_runtime;
alter default privileges for role postgres in schema veto
  grant usage, select on sequences to veto_intelligence_runtime;
alter default privileges for role postgres in schema veto
  grant execute on functions to veto_intelligence_runtime;

do $policies$
declare
  table_name text;
begin
  for table_name in
    select tablename from pg_tables where schemaname = 'veto'
  loop
    execute format(
      'drop policy if exists veto_intelligence_runtime_access on veto.%I',
      table_name
    );
    execute format(
      'create policy veto_intelligence_runtime_access on veto.%I for all to veto_intelligence_runtime using (true) with check (true)',
      table_name
    );
  end loop;
end
$policies$;

grant usage on schema public to veto_intelligence_runtime;
grant select, insert, update on table
  public.veto_market_safety_latest,
  public.veto_model_governance_latest,
  public.veto_champion_challenger_latest,
  public.veto_research_candidate_projection
to veto_intelligence_runtime;

drop policy if exists veto_intelligence_runtime_access
  on public.veto_market_safety_latest;
create policy veto_intelligence_runtime_access
  on public.veto_market_safety_latest
  for all to veto_intelligence_runtime using (true) with check (true);

drop policy if exists veto_intelligence_runtime_access
  on public.veto_model_governance_latest;
create policy veto_intelligence_runtime_access
  on public.veto_model_governance_latest
  for all to veto_intelligence_runtime using (true) with check (true);

drop policy if exists veto_intelligence_runtime_access
  on public.veto_champion_challenger_latest;
create policy veto_intelligence_runtime_access
  on public.veto_champion_challenger_latest
  for all to veto_intelligence_runtime using (true) with check (true);

drop policy if exists veto_intelligence_runtime_access
  on public.veto_research_candidate_projection;
create policy veto_intelligence_runtime_access
  on public.veto_research_candidate_projection
  for all to veto_intelligence_runtime using (true) with check (true);
