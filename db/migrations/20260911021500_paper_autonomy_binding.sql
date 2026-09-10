-- PAPER autonomy capital binding.
--
-- The autonomous worker is global while paper portfolios are user-scoped. Never
-- select an arbitrary active portfolio. This singleton server-only binding makes
-- the selected simulation epoch explicit and auditable. It does not grant LIVE
-- authority, observed-equity authority, or Proof-of-Edge eligibility.

create table if not exists veto.paper_autonomy_binding (
  singleton boolean primary key default true check (singleton),
  paper_portfolio_id uuid not null references veto.paper_portfolios(paper_portfolio_id) on delete restrict,
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  enabled boolean not null default false,
  source_class text not null default 'PAPER_SIMULATED' check (source_class = 'PAPER_SIMULATED'),
  capital_authority text not null default 'PAPER_ONLY' check (capital_authority = 'PAPER_ONLY'),
  observed_equity_eligible boolean not null default false check (observed_equity_eligible = false),
  grants_execution_authority boolean not null default false check (grants_execution_authority = false),
  grants_live_execution_authority boolean not null default false check (grants_live_execution_authority = false),
  eligible_for_proof_edge boolean not null default false check (eligible_for_proof_edge = false),
  bound_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  bound_by text not null default 'server-operator'
);

alter table veto.paper_autonomy_binding enable row level security;
revoke all on veto.paper_autonomy_binding from public, anon, authenticated;

create or replace function veto.validate_paper_autonomy_binding()
returns trigger
language plpgsql
security definer
set search_path = veto, public
as $$
declare
  v_owner uuid;
  v_status text;
  v_source text;
  v_authority text;
  v_observed boolean;
  v_execution boolean;
  v_proof boolean;
begin
  select owner_user_id, status, source_class, capital_authority,
         observed_equity_eligible, grants_execution_authority, eligible_for_proof_edge
    into v_owner, v_status, v_source, v_authority, v_observed, v_execution, v_proof
    from veto.paper_portfolios
   where paper_portfolio_id = new.paper_portfolio_id;

  if not found then
    raise exception 'PAPER_PORTFOLIO_REQUIRED';
  end if;
  if v_owner is distinct from new.owner_user_id then
    raise exception 'PAPER_PORTFOLIO_OWNER_MISMATCH';
  end if;
  if v_status <> 'ACTIVE' then
    raise exception 'PAPER_PORTFOLIO_NOT_ACTIVE';
  end if;
  if v_source <> 'PAPER_SIMULATED' or v_authority <> 'PAPER_ONLY'
     or v_observed or v_execution or v_proof then
    raise exception 'PAPER_PORTFOLIO_AUTHORITY_VIOLATION';
  end if;

  new.source_class := 'PAPER_SIMULATED';
  new.capital_authority := 'PAPER_ONLY';
  new.observed_equity_eligible := false;
  new.grants_execution_authority := false;
  new.grants_live_execution_authority := false;
  new.eligible_for_proof_edge := false;
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function veto.validate_paper_autonomy_binding() from public, anon, authenticated;

drop trigger if exists paper_autonomy_binding_validate on veto.paper_autonomy_binding;
create trigger paper_autonomy_binding_validate
before insert or update on veto.paper_autonomy_binding
for each row execute function veto.validate_paper_autonomy_binding();

-- Nullable lineage only. Existing observed-fund rows remain valid and no old
-- execution record is reclassified as PAPER.
alter table veto.capital_allocation_assessments
  add column if not exists paper_portfolio_id uuid references veto.paper_portfolios(paper_portfolio_id) on delete restrict;
alter table veto.execution_plans
  add column if not exists paper_portfolio_id uuid references veto.paper_portfolios(paper_portfolio_id) on delete restrict;
alter table veto.bot_autonomy_cycles
  add column if not exists paper_portfolio_id uuid references veto.paper_portfolios(paper_portfolio_id) on delete restrict;
alter table veto.paper_execution_intents
  add column if not exists paper_portfolio_id uuid references veto.paper_portfolios(paper_portfolio_id) on delete restrict;

create index if not exists capital_allocation_paper_portfolio_idx
  on veto.capital_allocation_assessments(paper_portfolio_id, assessed_at desc)
  where paper_portfolio_id is not null;
create index if not exists execution_plans_paper_portfolio_idx
  on veto.execution_plans(paper_portfolio_id, created_at desc)
  where paper_portfolio_id is not null;
create index if not exists bot_autonomy_cycles_paper_portfolio_idx
  on veto.bot_autonomy_cycles(paper_portfolio_id, created_at desc)
  where paper_portfolio_id is not null;
create index if not exists paper_execution_intents_portfolio_idx
  on veto.paper_execution_intents(paper_portfolio_id, created_at desc)
  where paper_portfolio_id is not null;

-- The runtime role is optional in local/test databases. Production veto_worker
-- inherits it. Browser roles receive no direct access to any underlying table.
-- GRANT alone is insufficient under RLS, so runtime-only policies are installed
-- dynamically only when the role exists.
do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname = 'veto_intelligence_runtime') then
    grant select on veto.paper_autonomy_binding to veto_intelligence_runtime;
    grant select on veto.paper_portfolios, veto.paper_portfolio_positions to veto_intelligence_runtime;

    drop policy if exists runtime_read on veto.paper_autonomy_binding;
    create policy runtime_read on veto.paper_autonomy_binding
      for select to veto_intelligence_runtime using (true);

    drop policy if exists runtime_read on veto.paper_portfolios;
    create policy runtime_read on veto.paper_portfolios
      for select to veto_intelligence_runtime using (true);

    drop policy if exists runtime_read on veto.paper_portfolio_positions;
    create policy runtime_read on veto.paper_portfolio_positions
      for select to veto_intelligence_runtime using (true);
  end if;
end
$runtime_access$;

comment on table veto.paper_autonomy_binding is
  'Explicit server-only binding from global PAPER autonomy to exactly one user paper-capital epoch. Disabled by default; grants no LIVE or observed-capital authority.';
comment on column veto.paper_autonomy_binding.enabled is
  'PAPER runtime selection gate only. Does not clear bot/execution kill switches and cannot enable LIVE transport.';
