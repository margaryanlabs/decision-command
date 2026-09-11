-- PAPER protective stop/target execution state.
--
-- Protective exits are simulated, reduce-only risk actions. They may close PAPER
-- positions even when new-entry authority is disabled, but can never grant LIVE
-- execution authority or create observed capital.

alter table veto.paper_execution_intents
  add column if not exists intent_kind text not null default 'ENTRY',
  add column if not exists parent_intent_id uuid,
  add column if not exists protection_id uuid,
  add column if not exists trigger_kind text,
  add column if not exists reduce_only boolean not null default false,
  add column if not exists requested_quantity numeric(28,12),
  add column if not exists approved_quantity numeric(28,12);

do $constraints$
begin
  if not exists (
    select 1 from pg_constraint where conname='paper_execution_intents_parent_intent_id_fkey'
  ) then
    alter table veto.paper_execution_intents
      add constraint paper_execution_intents_parent_intent_id_fkey
      foreign key(parent_intent_id) references veto.paper_execution_intents(intent_id) on delete restrict;
  end if;
  if not exists (
    select 1 from pg_constraint where conname='paper_execution_intents_protection_id_fkey'
  ) then
    alter table veto.paper_execution_intents
      add constraint paper_execution_intents_protection_id_fkey
      foreign key(protection_id) references veto.paper_protective_requirements(protection_id) on delete restrict;
  end if;
end
$constraints$;

alter table veto.paper_execution_intents
  drop constraint if exists paper_execution_intents_one_source_ck;
alter table veto.paper_execution_intents
  drop constraint if exists paper_execution_intents_intent_kind_check;
alter table veto.paper_execution_intents
  add constraint paper_execution_intents_intent_kind_check check (
    (
      intent_kind='ENTRY'
      and num_nonnulls(decision_id,autonomy_cycle_id)=1
      and parent_intent_id is null
      and protection_id is null
      and trigger_kind is null
      and reduce_only=false
      and requested_quantity is null
      and approved_quantity is null
    )
    or
    (
      intent_kind='PROTECTIVE_EXIT'
      and decision_id is null
      and autonomy_cycle_id is null
      and parent_intent_id is not null
      and protection_id is not null
      and trigger_kind in ('STOP_LOSS','TAKE_PROFIT')
      and reduce_only=true
      and mode='PAPER'
      and gate_decision='ACCEPT'
      and requested_quantity is not null and requested_quantity > 0
      and approved_quantity is not null and approved_quantity > 0
      and approved_quantity <= requested_quantity
    )
  );

create unique index if not exists paper_execution_intents_protection_exit_uq
  on veto.paper_execution_intents(protection_id)
  where intent_kind='PROTECTIVE_EXIT';

create table if not exists veto.paper_protective_runtime_state (
  protection_id uuid primary key references veto.paper_protective_requirements(protection_id) on delete restrict,
  paper_portfolio_id uuid not null references veto.paper_portfolios(paper_portfolio_id) on delete restrict,
  parent_intent_id uuid not null references veto.paper_execution_intents(intent_id) on delete restrict,
  status text not null default 'WATCHING' check (status in ('WATCHING','TRIGGERED','APPLIED','CANCELLED','HALTED')),
  last_checked_event_ts timestamptz,
  trigger_kind text check (trigger_kind is null or trigger_kind in ('STOP_LOSS','TAKE_PROFIT')),
  trigger_price_usd numeric(20,8),
  observed_mark_price_usd numeric(20,8),
  source_feature_event_ts timestamptz,
  requested_exit_quantity numeric(28,12),
  approved_exit_quantity numeric(28,12),
  exit_intent_id uuid unique references veto.paper_execution_intents(intent_id) on delete restrict,
  route_evidence jsonb not null default '{}'::jsonb,
  detail jsonb not null default '{}'::jsonb,
  triggered_at timestamptz,
  completed_at timestamptz,
  source_class text not null default 'PAPER_SIMULATED' check (source_class='PAPER_SIMULATED'),
  grants_live_execution_authority boolean not null default false check (grants_live_execution_authority=false),
  methodology_version text not null default 'paper-protective-runtime-v1',
  updated_at timestamptz not null default now()
);
create index if not exists paper_protective_runtime_status_idx
  on veto.paper_protective_runtime_state(status, updated_at);

alter table veto.paper_protective_runtime_state enable row level security;
revoke all on veto.paper_protective_runtime_state from public, anon, authenticated;

do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert,update on veto.paper_protective_runtime_state to veto_intelligence_runtime;
    drop policy if exists runtime_paper_protective_state on veto.paper_protective_runtime_state;
    create policy runtime_paper_protective_state on veto.paper_protective_runtime_state
      for all to veto_intelligence_runtime using (true) with check (
        source_class='PAPER_SIMULATED' and grants_live_execution_authority=false
      );
  end if;
end
$runtime_access$;

create or replace function veto.enforce_paper_protective_exit_lineage()
returns trigger
language plpgsql
security definer
set search_path = veto, public
as $$
declare
  v_parent_intent uuid;
  v_parent_portfolio uuid;
  v_parent_kind text;
  v_parent_mode text;
  v_parent_gate text;
  v_instrument text;
  v_exit_side text;
begin
  if new.intent_kind <> 'PROTECTIVE_EXIT' then
    return new;
  end if;

  select p.intent_id, parent.paper_portfolio_id, parent.intent_kind, parent.mode,
         parent.gate_decision, p.instrument_id, p.exit_side
    into v_parent_intent, v_parent_portfolio, v_parent_kind, v_parent_mode,
         v_parent_gate, v_instrument, v_exit_side
    from veto.paper_protective_requirements p
    join veto.paper_execution_intents parent on parent.intent_id=p.intent_id
   where p.protection_id=new.protection_id;

  if v_parent_intent is null
     or new.parent_intent_id is distinct from v_parent_intent
     or new.paper_portfolio_id is distinct from v_parent_portfolio
     or new.instrument_id is distinct from v_instrument
     or new.side is distinct from v_exit_side
     or v_parent_kind <> 'ENTRY'
     or v_parent_mode <> 'PAPER'
     or v_parent_gate <> 'ACCEPT'
     or new.mode <> 'PAPER'
     or new.gate_decision <> 'ACCEPT'
     or new.reduce_only is not true
     or new.allocation_id is not null
     or new.execution_plan_id is not null then
    raise exception 'PAPER_PROTECTIVE_EXIT_LINEAGE_VIOLATION';
  end if;
  return new;
end;
$$;
revoke all on function veto.enforce_paper_protective_exit_lineage() from public, anon, authenticated;
drop trigger if exists paper_protective_exit_lineage_guard on veto.paper_execution_intents;
create trigger paper_protective_exit_lineage_guard
before insert or update of intent_kind,parent_intent_id,protection_id,paper_portfolio_id,
  instrument_id,side,mode,gate_decision,reduce_only,allocation_id,execution_plan_id
on veto.paper_execution_intents
for each row execute function veto.enforce_paper_protective_exit_lineage();

-- Evolve the fill budget guard: ENTRY intents are notional-budgeted; protective
-- exits are quantity-budgeted so adverse modeled exit slippage can never flip a
-- reduce-only position merely because exit price differs from trigger mark.
create or replace function veto.enforce_paper_fill_budget()
returns trigger
language plpgsql
security definer
set search_path = veto, public
as $$
declare
  v_approved_notional numeric;
  v_approved_quantity numeric;
  v_mode text;
  v_gate text;
  v_kind text;
  v_existing numeric;
  v_tolerance numeric;
begin
  select approved_notional_usd, approved_quantity, mode, gate_decision, intent_kind
    into v_approved_notional, v_approved_quantity, v_mode, v_gate, v_kind
    from veto.paper_execution_intents
   where intent_id=new.intent_id;

  if v_approved_notional is null or v_mode <> 'PAPER' or v_gate <> 'ACCEPT' then
    raise exception 'PAPER_FILL_WITHOUT_ACCEPTED_PAPER_INTENT';
  end if;

  if v_kind='PROTECTIVE_EXIT' then
    if v_approved_quantity is null or v_approved_quantity <= 0 then
      raise exception 'PAPER_PROTECTIVE_EXIT_QUANTITY_REQUIRED';
    end if;
    select coalesce(sum(filled_quantity),0) into v_existing
      from veto.paper_execution_fills
     where intent_id=new.intent_id
       and (tg_op='INSERT' or fill_id is distinct from new.fill_id);
    v_tolerance := greatest(0.000000000001::numeric, v_approved_quantity * 0.000001::numeric);
    if v_existing + new.filled_quantity > v_approved_quantity + v_tolerance then
      raise exception 'PAPER_PROTECTIVE_EXIT_OVERFILL';
    end if;
  else
    select coalesce(sum(filled_notional_usd),0) into v_existing
      from veto.paper_execution_fills
     where intent_id=new.intent_id
       and (tg_op='INSERT' or fill_id is distinct from new.fill_id);
    v_tolerance := greatest(0.01::numeric, v_approved_notional * 0.000001::numeric);
    if v_existing + new.filled_notional_usd > v_approved_notional + v_tolerance then
      raise exception 'PAPER_FILL_BUDGET_EXCEEDED';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function veto.enforce_paper_fill_budget() from public, anon, authenticated;

comment on table veto.paper_protective_runtime_state is
  'Server-only PAPER stop/target watcher state. Simulated risk exits only; never LIVE execution authority.';
comment on column veto.paper_execution_intents.intent_kind is
  'ENTRY is decision-driven; PROTECTIVE_EXIT is mechanical reduce-only PAPER risk execution.';