-- V178: evidence-only protective stop/target requirements for modeled PAPER fills.
--
-- This table records the protection that MUST cover a modeled filled position.
-- It does not create exchange orders and grants no live execution authority.

begin;

create table if not exists veto.paper_protective_requirements (
  protection_id uuid primary key default gen_random_uuid(),
  fill_id uuid not null unique references veto.paper_execution_fills(fill_id) on delete restrict,
  intent_id uuid not null references veto.paper_execution_intents(intent_id) on delete restrict,
  autonomy_cycle_id uuid references veto.bot_autonomy_cycles(autonomy_cycle_id) on delete restrict,
  instrument_id text not null,
  entry_side text not null check(entry_side in ('BUY','SELL')),
  exit_side text not null check(exit_side in ('BUY','SELL')),
  planned_entry_price_usd numeric not null check(planned_entry_price_usd > 0),
  observed_fill_price_usd numeric not null check(observed_fill_price_usd > 0),
  filled_quantity numeric not null check(filled_quantity > 0),
  stop_trigger_price_usd numeric not null check(stop_trigger_price_usd > 0),
  target_trigger_price_usd numeric not null check(target_trigger_price_usd > 0),
  stop_coverage_quantity numeric not null check(stop_coverage_quantity > 0),
  target_coverage_quantity numeric not null check(target_coverage_quantity > 0),
  reduce_only_required boolean not null default true check(reduce_only_required),
  coverage_state text not null check(coverage_state in ('FULL')),
  grants_execution_authority boolean not null default false check(not grants_execution_authority),
  evidence jsonb not null default '{}'::jsonb,
  methodology_version text not null default 'protective-orders-v2-evidence-only',
  created_at timestamptz not null default now(),
  check(stop_coverage_quantity = filled_quantity),
  check(target_coverage_quantity = filled_quantity),
  check(
    (entry_side='BUY' and exit_side='SELL'
      and stop_trigger_price_usd < least(planned_entry_price_usd,observed_fill_price_usd)
      and target_trigger_price_usd > greatest(planned_entry_price_usd,observed_fill_price_usd))
    or
    (entry_side='SELL' and exit_side='BUY'
      and stop_trigger_price_usd > greatest(planned_entry_price_usd,observed_fill_price_usd)
      and target_trigger_price_usd < least(planned_entry_price_usd,observed_fill_price_usd))
  )
);

create index if not exists paper_protective_requirements_intent_idx
  on veto.paper_protective_requirements(intent_id,created_at desc);
create index if not exists paper_protective_requirements_cycle_idx
  on veto.paper_protective_requirements(autonomy_cycle_id,created_at desc)
  where autonomy_cycle_id is not null;

alter table veto.paper_protective_requirements enable row level security;
revoke all on veto.paper_protective_requirements from anon,authenticated;

do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert on veto.paper_protective_requirements to veto_intelligence_runtime;
    drop policy if exists runtime_all on veto.paper_protective_requirements;
    create policy runtime_all on veto.paper_protective_requirements
      for all to veto_intelligence_runtime using (true) with check (true);
  end if;
end
$runtime_access$;

comment on table veto.paper_protective_requirements is
  'Append-only proof that each modeled PAPER fill has full reduce-only stop/target coverage. Evidence only; never exchange execution authority.';
comment on column veto.paper_protective_requirements.grants_execution_authority is
  'Must remain false. Protective evidence cannot authorize exchange writes.';

commit;
