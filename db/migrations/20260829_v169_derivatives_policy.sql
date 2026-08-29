-- V169: server-authoritative derivatives / leverage policy.
--
-- This adds configurable instrument, margin and leverage semantics to the existing
-- fail-closed PAPER/SHADOW pipeline. It does NOT add an exchange order transport,
-- trading credentials, withdrawal authority or automatic live execution.

begin;

create table if not exists veto.derivatives_policy_state (
  singleton boolean primary key default true check (singleton),
  instrument_mode text not null default 'PERPETUAL'
    check (instrument_mode in ('SPOT','PERPETUAL','AUTO')),
  margin_mode text not null default 'ISOLATED'
    check (margin_mode in ('ISOLATED','CROSS')),
  position_mode text not null default 'ONE_WAY'
    check (position_mode in ('ONE_WAY','HEDGE')),
  target_leverage numeric not null default 3
    check (target_leverage between 1 and 20),
  maximum_leverage numeric not null default 5
    check (maximum_leverage between 1 and 20 and maximum_leverage >= target_leverage),
  minimum_liquidation_buffer_pct numeric not null default 15
    check (minimum_liquidation_buffer_pct between 5 and 99),
  maximum_abs_funding_rate_bps numeric not null default 5
    check (maximum_abs_funding_rate_bps >= 0),
  maximum_margin_utilization_pct numeric not null default 35
    check (maximum_margin_utilization_pct > 0 and maximum_margin_utilization_pct <= 100),
  allow_cross_margin boolean not null default false,
  reduce_only_exits_required boolean not null default true check (reduce_only_exits_required),
  policy_version text not null default 'derivatives-policy-v1',
  updated_at timestamptz not null default now(),
  updated_by text not null default 'migration',
  check (margin_mode <> 'CROSS' or allow_cross_margin),
  check (instrument_mode <> 'SPOT' or (target_leverage = 1 and maximum_leverage = 1 and margin_mode = 'ISOLATED'))
);

insert into veto.derivatives_policy_state(singleton)
values(true)
on conflict(singleton) do nothing;

alter table veto.derivatives_policy_state enable row level security;
revoke all on veto.derivatives_policy_state from public,anon,authenticated;

do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert,update on veto.derivatives_policy_state to veto_intelligence_runtime;
    drop policy if exists runtime_all on veto.derivatives_policy_state;
    create policy runtime_all on veto.derivatives_policy_state
      for all to veto_intelligence_runtime using (true) with check (true);
  end if;
end
$runtime_access$;

create table if not exists public.veto_derivatives_policy_status (
  singleton boolean primary key default true check (singleton),
  instrument_mode text not null,
  margin_mode text not null,
  position_mode text not null,
  target_leverage numeric not null,
  maximum_leverage numeric not null,
  minimum_liquidation_buffer_pct numeric not null,
  maximum_abs_funding_rate_bps numeric not null,
  maximum_margin_utilization_pct numeric not null,
  allow_cross_margin boolean not null,
  reduce_only_exits_required boolean not null,
  policy_version text not null,
  updated_at timestamptz not null
);

alter table public.veto_derivatives_policy_status enable row level security;
revoke all on public.veto_derivatives_policy_status from public,anon,authenticated;
grant select on public.veto_derivatives_policy_status to anon,authenticated;
drop policy if exists veto_derivatives_policy_status_read on public.veto_derivatives_policy_status;
create policy veto_derivatives_policy_status_read on public.veto_derivatives_policy_status
  for select to anon,authenticated using (true);

create or replace function veto.sync_derivatives_policy_status()
returns trigger
language plpgsql
security definer
set search_path=public,veto
as $$
begin
  insert into public.veto_derivatives_policy_status(
    singleton,instrument_mode,margin_mode,position_mode,target_leverage,maximum_leverage,
    minimum_liquidation_buffer_pct,maximum_abs_funding_rate_bps,
    maximum_margin_utilization_pct,allow_cross_margin,reduce_only_exits_required,
    policy_version,updated_at
  ) values (
    true,new.instrument_mode,new.margin_mode,new.position_mode,new.target_leverage,new.maximum_leverage,
    new.minimum_liquidation_buffer_pct,new.maximum_abs_funding_rate_bps,
    new.maximum_margin_utilization_pct,new.allow_cross_margin,new.reduce_only_exits_required,
    new.policy_version,new.updated_at
  )
  on conflict(singleton) do update set
    instrument_mode=excluded.instrument_mode,
    margin_mode=excluded.margin_mode,
    position_mode=excluded.position_mode,
    target_leverage=excluded.target_leverage,
    maximum_leverage=excluded.maximum_leverage,
    minimum_liquidation_buffer_pct=excluded.minimum_liquidation_buffer_pct,
    maximum_abs_funding_rate_bps=excluded.maximum_abs_funding_rate_bps,
    maximum_margin_utilization_pct=excluded.maximum_margin_utilization_pct,
    allow_cross_margin=excluded.allow_cross_margin,
    reduce_only_exits_required=excluded.reduce_only_exits_required,
    policy_version=excluded.policy_version,
    updated_at=excluded.updated_at;
  return new;
end $$;

revoke all on function veto.sync_derivatives_policy_status() from public,anon,authenticated;

drop trigger if exists trg_sync_derivatives_policy_status on veto.derivatives_policy_state;
create trigger trg_sync_derivatives_policy_status
after insert or update on veto.derivatives_policy_state
for each row execute function veto.sync_derivatives_policy_status();

insert into public.veto_derivatives_policy_status(
  singleton,instrument_mode,margin_mode,position_mode,target_leverage,maximum_leverage,
  minimum_liquidation_buffer_pct,maximum_abs_funding_rate_bps,
  maximum_margin_utilization_pct,allow_cross_margin,reduce_only_exits_required,
  policy_version,updated_at
)
select
  singleton,instrument_mode,margin_mode,position_mode,target_leverage,maximum_leverage,
  minimum_liquidation_buffer_pct,maximum_abs_funding_rate_bps,
  maximum_margin_utilization_pct,allow_cross_margin,reduce_only_exits_required,
  policy_version,updated_at
from veto.derivatives_policy_state
where singleton=true
on conflict(singleton) do update set
  instrument_mode=excluded.instrument_mode,
  margin_mode=excluded.margin_mode,
  position_mode=excluded.position_mode,
  target_leverage=excluded.target_leverage,
  maximum_leverage=excluded.maximum_leverage,
  minimum_liquidation_buffer_pct=excluded.minimum_liquidation_buffer_pct,
  maximum_abs_funding_rate_bps=excluded.maximum_abs_funding_rate_bps,
  maximum_margin_utilization_pct=excluded.maximum_margin_utilization_pct,
  allow_cross_margin=excluded.allow_cross_margin,
  reduce_only_exits_required=excluded.reduce_only_exits_required,
  policy_version=excluded.policy_version,
  updated_at=excluded.updated_at;

-- Persist the exact derivative semantics that were used for a pre-trade plan.
alter table veto.execution_plans
  add column if not exists instrument_mode text,
  add column if not exists margin_mode text,
  add column if not exists position_mode text,
  add column if not exists leverage numeric,
  add column if not exists maximum_leverage numeric,
  add column if not exists required_initial_margin_usd numeric,
  add column if not exists estimated_liquidation_buffer_pct numeric,
  add column if not exists maximum_abs_funding_rate_bps numeric,
  add column if not exists reduce_only_exits_required boolean;

alter table veto.paper_execution_intents
  add column if not exists instrument_mode text,
  add column if not exists margin_mode text,
  add column if not exists position_mode text,
  add column if not exists leverage numeric,
  add column if not exists required_initial_margin_usd numeric,
  add column if not exists estimated_liquidation_buffer_pct numeric,
  add column if not exists reduce_only_exits_required boolean;

comment on table veto.derivatives_policy_state is
  'Server-authoritative futures/spot, margin and leverage limits. This policy does not itself grant execution authority.';
comment on table public.veto_derivatives_policy_status is
  'Read-only non-sensitive projection of current VETO derivatives policy.';
comment on column veto.execution_plans.leverage is
  'Gross exposure leverage planned for this immutable pre-trade route. Not permission to place an exchange order.';
comment on column veto.execution_plans.estimated_liquidation_buffer_pct is
  'Exchange-agnostic conservative preflight proxy. Live adapters must use venue-native liquidation data.';

commit;
