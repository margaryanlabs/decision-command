-- V161: immutable audit ledger for the VETO autonomy stack.
--
-- Records what evidence was available, which gates were evaluated and why a
-- bot cycle became READY/WAIT/VETO/OBSERVE. This table has NO order transport,
-- credentials or live execution authority.

create table if not exists veto.bot_autonomy_cycles (
  autonomy_cycle_id uuid primary key default gen_random_uuid(),
  symbol text not null,
  direction text check (direction in ('LONG','SHORT')),
  admission_event_ts timestamptz,
  mode text not null check (mode in (
    'SIGNAL_ONLY','ALGORITHMIC_PAPER','EXECUTION_AGENT','GUARDED_LIVE'
  )),
  final_state text not null check (final_state in ('OBSERVE','READY','WAIT','VETO','LOCKED')),
  data_gaps text[] not null default '{}',
  selected_strategy_id text,
  selected_strategy_family text,
  meta_authority text,
  meta_risk_only boolean not null default false,
  portfolio_state text,
  portfolio_size_multiplier numeric,
  stress_state text,
  algorithmic_order jsonb,
  execution_agent jsonb,
  input_snapshot jsonb not null default '{}'::jsonb,
  reasons text[] not null default '{}',
  orchestrator_version text not null default 'autonomy-orchestrator-v1',
  created_at timestamptz not null default now(),
  unique(symbol,direction,admission_event_ts,mode)
);

create index if not exists bot_autonomy_cycles_symbol_time_idx
  on veto.bot_autonomy_cycles(symbol,created_at desc);
create index if not exists bot_autonomy_cycles_state_time_idx
  on veto.bot_autonomy_cycles(final_state,created_at desc);

alter table veto.bot_autonomy_cycles enable row level security;
revoke all on veto.bot_autonomy_cycles from public,anon,authenticated;

do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert on veto.bot_autonomy_cycles to veto_intelligence_runtime;
    drop policy if exists runtime_all on veto.bot_autonomy_cycles;
    create policy runtime_all on veto.bot_autonomy_cycles
      for all to veto_intelligence_runtime using (true) with check (true);
  end if;
end
$runtime_access$;

create or replace function public.veto_bot_autonomy_latest(p_limit integer default 40)
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  payload jsonb;
begin
  select coalesce(jsonb_agg(row_data order by created_at desc),'[]'::jsonb)
  into payload
  from (
    select created_at,jsonb_build_object(
      'autonomy_cycle_id',autonomy_cycle_id,
      'symbol',symbol,
      'direction',direction,
      'admission_event_ts',admission_event_ts,
      'mode',mode,
      'final_state',final_state,
      'data_gaps',data_gaps,
      'selected_strategy_id',selected_strategy_id,
      'selected_strategy_family',selected_strategy_family,
      'meta_authority',meta_authority,
      'meta_risk_only',meta_risk_only,
      'portfolio_state',portfolio_state,
      'portfolio_size_multiplier',portfolio_size_multiplier,
      'stress_state',stress_state,
      'reasons',reasons,
      'orchestrator_version',orchestrator_version,
      'created_at',created_at,
      'automatic_live_authority',false
    ) row_data
    from veto.bot_autonomy_cycles
    order by created_at desc
    limit greatest(1,least(coalesce(p_limit,40),100))
  ) q;
  return payload;
end;
$$;

revoke all on function public.veto_bot_autonomy_latest(integer) from public,anon;
grant execute on function public.veto_bot_autonomy_latest(integer) to authenticated;

comment on table veto.bot_autonomy_cycles is
  'Immutable autonomy decision evidence. A READY row is not an order and grants no live execution authority.';
comment on function public.veto_bot_autonomy_latest(integer) is
  'Non-secret autonomy audit surface. Deliberately excludes private account snapshots and order payloads.';
