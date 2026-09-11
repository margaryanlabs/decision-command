-- PAPER-only risk/accounting state.
--
-- This migration does not create observed capital, exchange connectivity or LIVE
-- execution authority. All capital comes from an explicitly user-created V172
-- paper portfolio and remains PAPER_SIMULATED / PAPER_ONLY.

create table if not exists veto.paper_portfolio_risk_state (
  paper_portfolio_id uuid primary key references veto.paper_portfolios(paper_portfolio_id) on delete cascade,
  session_date date not null default current_date,
  session_start_equity_usd numeric(20,8) not null check (session_start_equity_usd > 0),
  high_watermark_equity_usd numeric(20,8) not null check (high_watermark_equity_usd > 0),
  consecutive_losses integer not null default 0 check (consecutive_losses >= 0),
  kill_switch boolean not null default true,
  source_class text not null default 'PAPER_SIMULATED' check (source_class = 'PAPER_SIMULATED'),
  capital_authority text not null default 'PAPER_ONLY' check (capital_authority = 'PAPER_ONLY'),
  grants_live_execution_authority boolean not null default false check (grants_live_execution_authority = false),
  eligible_for_proof_edge boolean not null default false check (eligible_for_proof_edge = false),
  updated_at timestamptz not null default now()
);

create table if not exists veto.paper_fill_applications (
  fill_id uuid primary key references veto.paper_execution_fills(fill_id) on delete restrict,
  intent_id uuid not null references veto.paper_execution_intents(intent_id) on delete restrict,
  paper_portfolio_id uuid not null references veto.paper_portfolios(paper_portfolio_id) on delete restrict,
  applied_at timestamptz not null default now(),
  realized_pnl_delta_usd numeric(20,8) not null default 0,
  modeled_transaction_cost_usd numeric(20,8) not null default 0 check (modeled_transaction_cost_usd >= 0),
  closed_quantity numeric(28,12) not null default 0 check (closed_quantity >= 0),
  opened_quantity numeric(28,12) not null default 0 check (opened_quantity >= 0),
  flipped boolean not null default false,
  cash_after_usd numeric(20,8) not null,
  equity_after_usd numeric(20,8) not null check (equity_after_usd > 0),
  position_before jsonb,
  position_after jsonb,
  risk_state_after jsonb not null default '{}'::jsonb,
  source_class text not null default 'PAPER_SIMULATED' check (source_class = 'PAPER_SIMULATED'),
  grants_live_execution_authority boolean not null default false check (grants_live_execution_authority = false),
  methodology_version text not null default 'paper-accounting-v1'
);

create index if not exists paper_fill_applications_portfolio_time_idx
  on veto.paper_fill_applications(paper_portfolio_id, applied_at desc);
create index if not exists paper_fill_applications_intent_idx
  on veto.paper_fill_applications(intent_id);

alter table veto.paper_portfolio_risk_state enable row level security;
alter table veto.paper_fill_applications enable row level security;
revoke all on veto.paper_portfolio_risk_state, veto.paper_fill_applications from public, anon, authenticated;

-- Runtime accounting can alter only simulated balance fields on the portfolio.
-- Authority flags remain non-updatable even for the runtime role.
do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert,update on veto.paper_portfolio_risk_state to veto_intelligence_runtime;
    grant select,insert on veto.paper_fill_applications to veto_intelligence_runtime;
    grant select,insert,update,delete on veto.paper_portfolio_positions to veto_intelligence_runtime;
    grant select on veto.paper_portfolios to veto_intelligence_runtime;
    grant update (cash_usd,realized_pnl_usd,fees_usd,funding_usd,updated_at)
      on veto.paper_portfolios to veto_intelligence_runtime;

    drop policy if exists runtime_paper_risk_state on veto.paper_portfolio_risk_state;
    create policy runtime_paper_risk_state on veto.paper_portfolio_risk_state
      for all to veto_intelligence_runtime using (true) with check (true);

    drop policy if exists runtime_paper_fill_applications on veto.paper_fill_applications;
    create policy runtime_paper_fill_applications on veto.paper_fill_applications
      for select to veto_intelligence_runtime using (true);
    drop policy if exists runtime_paper_fill_applications_insert on veto.paper_fill_applications;
    create policy runtime_paper_fill_applications_insert on veto.paper_fill_applications
      for insert to veto_intelligence_runtime with check (true);

    drop policy if exists runtime_paper_positions on veto.paper_portfolio_positions;
    create policy runtime_paper_positions on veto.paper_portfolio_positions
      for all to veto_intelligence_runtime using (true) with check (true);

    drop policy if exists runtime_paper_portfolio_read on veto.paper_portfolios;
    create policy runtime_paper_portfolio_read on veto.paper_portfolios
      for select to veto_intelligence_runtime using (true);
    drop policy if exists runtime_paper_portfolio_accounting_update on veto.paper_portfolios;
    create policy runtime_paper_portfolio_accounting_update on veto.paper_portfolios
      for update to veto_intelligence_runtime using (source_class='PAPER_SIMULATED' and capital_authority='PAPER_ONLY')
      with check (
        source_class='PAPER_SIMULATED'
        and capital_authority='PAPER_ONLY'
        and observed_equity_eligible=false
        and grants_execution_authority=false
        and eligible_for_proof_edge=false
      );
  end if;
end
$runtime_access$;

comment on table veto.paper_portfolio_risk_state is
  'PAPER-only session anchors and independent kill switch. Never observed capital and never LIVE authority.';
comment on table veto.paper_fill_applications is
  'Append-only idempotency/accounting ledger for modeled PAPER fills. fill_id is the exactly-once application key.';
