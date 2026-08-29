-- V172: authenticated Paper Portfolio contract.
--
-- Paper capital is deliberately segregated from observed exchange capital.
-- It may support simulation, sizing and PAPER lifecycle UX, but it must never
-- satisfy observed-equity gates, grant execution authority, or enter official
-- Proof-of-Edge as observed/live capital.

create table if not exists veto.paper_portfolios (
  paper_portfolio_id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Paper Portfolio',
  starting_equity_usd numeric(20,8) not null check (starting_equity_usd > 0),
  cash_usd numeric(20,8) not null check (cash_usd >= 0),
  realized_pnl_usd numeric(20,8) not null default 0,
  fees_usd numeric(20,8) not null default 0 check (fees_usd >= 0),
  funding_usd numeric(20,8) not null default 0,
  status text not null default 'ACTIVE' check (status in ('ACTIVE','ARCHIVED','RESET')),
  source_class text not null default 'PAPER_SIMULATED' check (source_class = 'PAPER_SIMULATED'),
  capital_authority text not null default 'PAPER_ONLY' check (capital_authority = 'PAPER_ONLY'),
  observed_equity_eligible boolean not null default false check (observed_equity_eligible = false),
  grants_execution_authority boolean not null default false check (grants_execution_authority = false),
  eligible_for_proof_edge boolean not null default false check (eligible_for_proof_edge = false),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reset_at timestamptz
);

create unique index if not exists paper_portfolios_one_active_per_owner_idx
  on veto.paper_portfolios(owner_user_id)
  where status = 'ACTIVE';
create index if not exists paper_portfolios_owner_history_idx
  on veto.paper_portfolios(owner_user_id, created_at desc);

create table if not exists veto.paper_portfolio_positions (
  paper_position_id uuid primary key default gen_random_uuid(),
  paper_portfolio_id uuid not null references veto.paper_portfolios(paper_portfolio_id) on delete cascade,
  symbol text not null,
  side text not null check (side in ('LONG','SHORT')),
  size_base numeric(28,12) not null default 0 check (size_base >= 0),
  notional_usd numeric(20,8) not null default 0 check (notional_usd >= 0),
  entry_price numeric(28,12) not null check (entry_price > 0),
  mark_price numeric(28,12) check (mark_price > 0),
  unrealized_pnl_usd numeric(20,8) not null default 0,
  leverage numeric(10,4) not null default 1 check (leverage >= 1 and leverage <= 20),
  liquidation_price numeric(28,12) check (liquidation_price > 0),
  instrument_mode text not null default 'PERPETUAL' check (instrument_mode in ('SPOT','PERPETUAL')),
  margin_mode text not null default 'ISOLATED' check (margin_mode in ('ISOLATED','CROSS')),
  opened_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(paper_portfolio_id, symbol, side)
);

create index if not exists paper_positions_portfolio_idx
  on veto.paper_portfolio_positions(paper_portfolio_id, updated_at desc);

alter table veto.paper_portfolios enable row level security;
alter table veto.paper_portfolio_positions enable row level security;
revoke all on veto.paper_portfolios, veto.paper_portfolio_positions from public, anon, authenticated;

-- Browser access goes through narrow authenticated RPCs only. Underlying tables
-- remain unavailable to the publishable key, which keeps the authority boundary
-- explicit and makes it impossible to query another user's paper state directly.
create or replace function public.veto_get_paper_portfolio()
returns table (
  paper_portfolio_id uuid,
  name text,
  starting_equity_usd numeric,
  cash_usd numeric,
  realized_pnl_usd numeric,
  fees_usd numeric,
  funding_usd numeric,
  status text,
  source_class text,
  capital_authority text,
  observed_equity_eligible boolean,
  grants_execution_authority boolean,
  eligible_for_proof_edge boolean,
  created_at timestamptz,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = public, veto
as $$
  select
    p.paper_portfolio_id,
    p.name,
    p.starting_equity_usd,
    p.cash_usd,
    p.realized_pnl_usd,
    p.fees_usd,
    p.funding_usd,
    p.status,
    p.source_class,
    p.capital_authority,
    p.observed_equity_eligible,
    p.grants_execution_authority,
    p.eligible_for_proof_edge,
    p.created_at,
    p.updated_at
  from veto.paper_portfolios p
  where p.owner_user_id = auth.uid()
    and p.status = 'ACTIVE'
  order by p.updated_at desc
  limit 1;
$$;

create or replace function public.veto_upsert_paper_portfolio(
  p_starting_equity_usd numeric,
  p_name text default 'Paper Portfolio'
)
returns uuid
language plpgsql
security definer
set search_path = public, veto
as $$
declare
  v_user_id uuid := auth.uid();
  v_id uuid;
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  if p_starting_equity_usd is null or p_starting_equity_usd < 100 or p_starting_equity_usd > 1000000000 then
    raise exception 'PAPER_EQUITY_OUT_OF_RANGE';
  end if;

  -- A reset creates a new immutable paper-capital epoch instead of rewriting
  -- the old starting balance. Historical PAPER outcomes therefore keep lineage.
  update veto.paper_portfolios
     set status = 'RESET', reset_at = now(), updated_at = now()
   where owner_user_id = v_user_id
     and status = 'ACTIVE';

  insert into veto.paper_portfolios(
    owner_user_id, name, starting_equity_usd, cash_usd,
    source_class, capital_authority, observed_equity_eligible,
    grants_execution_authority, eligible_for_proof_edge
  ) values (
    v_user_id,
    coalesce(nullif(trim(p_name), ''), 'Paper Portfolio'),
    p_starting_equity_usd,
    p_starting_equity_usd,
    'PAPER_SIMULATED', 'PAPER_ONLY', false, false, false
  )
  returning paper_portfolio_id into v_id;

  return v_id;
end;
$$;

create or replace function public.veto_archive_paper_portfolio()
returns boolean
language plpgsql
security definer
set search_path = public, veto
as $$
declare
  v_user_id uuid := auth.uid();
  v_count integer;
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  update veto.paper_portfolios
     set status = 'ARCHIVED', updated_at = now()
   where owner_user_id = v_user_id
     and status = 'ACTIVE';
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$$;

revoke all on function public.veto_get_paper_portfolio() from public, anon;
revoke all on function public.veto_upsert_paper_portfolio(numeric, text) from public, anon;
revoke all on function public.veto_archive_paper_portfolio() from public, anon;
grant execute on function public.veto_get_paper_portfolio() to authenticated;
grant execute on function public.veto_upsert_paper_portfolio(numeric, text) to authenticated;
grant execute on function public.veto_archive_paper_portfolio() to authenticated;

comment on table veto.paper_portfolios is
  'User-scoped simulated capital. Hard-separated from observed equity, execution authority and official Proof-of-Edge.';
comment on table veto.paper_portfolio_positions is
  'Simulated positions belonging only to a VETO Paper Portfolio epoch; never an observed venue account.';
comment on function public.veto_upsert_paper_portfolio(numeric, text) is
  'Starts a new paper-capital epoch; previous active epoch is preserved as RESET for audit lineage.';
