-- V82: immutable decision, action, outcome and correction memory.
--
-- User-private trading data is never made public and is not eligible for an
-- aggregate research snapshot without an explicit active consent scope.

create table if not exists veto.consent_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  scope text not null check (scope in (
    'PRIVATE_DECISION_STORAGE',
    'PRIVATE_OUTCOME_STORAGE',
    'ANONYMIZED_PRODUCT_ANALYTICS',
    'AGGREGATED_RESEARCH',
    'MODEL_IMPROVEMENT'
  )),
  status text not null check (status in ('GRANTED', 'REVOKED')),
  policy_version text not null,
  granted_at timestamptz,
  revoked_at timestamptz,
  evidence jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check (
    (status = 'GRANTED' and granted_at is not null and revoked_at is null)
    or (status = 'REVOKED' and revoked_at is not null)
  )
);

create index if not exists consent_records_active_idx
  on veto.consent_records (user_id, scope, granted_at desc)
  where status = 'GRANTED';

create table if not exists veto.trade_hypotheses (
  hypothesis_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  instrument_id text not null,
  direction text not null check (direction in ('LONG', 'SHORT')),
  entry numeric not null check (entry > 0),
  stop numeric not null check (stop > 0),
  target numeric not null check (target > 0),
  position_size numeric not null check (position_size > 0),
  account_size numeric check (account_size > 0),
  horizon text not null,
  strategy_tag text,
  risk_constraints jsonb not null default '{}'::jsonb,
  entry_conditions jsonb not null default '[]'::jsonb,
  status text not null default 'ACTIVE' check (status in (
    'DRAFT', 'ACTIVE', 'TRIGGERED', 'CANCELLED', 'EXPIRED'
  )),
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists veto.decision_records (
  decision_id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  hypothesis_id uuid references veto.trade_hypotheses(hypothesis_id),
  supersedes_decision_id uuid references veto.decision_records(decision_id),
  decision_version integer not null default 1 check (decision_version > 0),
  instrument_id text not null,
  direction text not null check (direction in ('LONG', 'SHORT')),
  entry numeric not null check (entry > 0),
  stop numeric not null check (stop > 0),
  target numeric not null check (target > 0),
  position_size numeric not null check (position_size > 0),
  account_size numeric check (account_size > 0),
  horizon text not null,
  strategy_tag text,
  decision text not null check (decision in (
    'ENTER', 'WAIT', 'REDUCE', 'EXIT', 'VETO', 'DECISION_UNAVAILABLE'
  )),
  confidence numeric not null check (confidence between 0 and 100),
  confidence_components jsonb not null,
  expected_value jsonb,
  regime_probabilities jsonb not null,
  market_context jsonb not null,
  data_quality jsonb not null,
  event_risk jsonb not null default '{}'::jsonb,
  execution_analysis jsonb not null default '{}'::jsonb,
  portfolio_effect jsonb not null default '{}'::jsonb,
  evidence jsonb not null default '[]'::jsonb,
  counter_evidence jsonb not null default '[]'::jsonb,
  risks jsonb not null default '[]'::jsonb,
  feature_snapshot_reference text not null,
  raw_lineage_references text[] not null default '{}',
  schema_version text not null,
  model_version text not null,
  calculation_version text not null,
  privacy_scope text not null default 'PRIVATE_USER' check (privacy_scope in (
    'PUBLIC_MARKET', 'VETO_DERIVED', 'PRIVATE_USER'
  )),
  created_at timestamptz not null,
  expires_at timestamptz not null,
  market_change_indicator numeric not null default 0,
  check (expires_at > created_at),
  check ((privacy_scope = 'PRIVATE_USER' and user_id is not null) or privacy_scope <> 'PRIVATE_USER'),
  unique (supersedes_decision_id, decision_version)
);

create index if not exists decision_records_user_journal_idx
  on veto.decision_records (user_id, created_at desc);
create index if not exists decision_records_outcome_due_idx
  on veto.decision_records (created_at, instrument_id);
create index if not exists decision_records_filters_idx
  on veto.decision_records (instrument_id, decision, horizon, created_at desc);

create table if not exists veto.decision_factors (
  decision_id uuid not null references veto.decision_records(decision_id) on delete cascade,
  ordinal smallint not null check (ordinal >= 0),
  factor text not null,
  contribution numeric not null,
  evidence text not null,
  feature_name text,
  feature_version text not null,
  feature_quality numeric not null check (feature_quality between 0 and 100),
  lineage_references text[] not null default '{}',
  primary key (decision_id, ordinal)
);

create table if not exists veto.reevaluation_conditions (
  condition_id text primary key default gen_random_uuid()::text,
  decision_id uuid not null references veto.decision_records(decision_id) on delete cascade,
  metric text not null,
  operator text not null check (operator in ('gt', 'gte', 'lt', 'lte', 'between', 'eq')),
  threshold jsonb not null,
  current_value jsonb,
  description text not null,
  source text not null,
  calculation_version text not null,
  status text not null default 'PENDING' check (status in (
    'PENDING', 'SATISFIED', 'INVALIDATED', 'EXPIRED'
  )),
  last_evaluated_at timestamptz,
  satisfied_at timestamptz,
  unique (decision_id, metric, operator, threshold)
);

create index if not exists reevaluation_conditions_pending_idx
  on veto.reevaluation_conditions (status, last_evaluated_at)
  where status = 'PENDING';

create table if not exists veto.user_actions (
  action_id uuid primary key default gen_random_uuid(),
  decision_id uuid not null references veto.decision_records(decision_id),
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null check (action in (
    'ACCEPTED', 'REJECTED', 'WAITED', 'OVERRIDDEN_ENTER', 'OVERRIDDEN_EXIT', 'IGNORED'
  )),
  reason text,
  acted_at timestamptz not null default now(),
  consent_scope text not null default 'PRIVATE_DECISION_STORAGE',
  metadata jsonb not null default '{}'::jsonb
);

create table if not exists veto.executions (
  execution_id uuid primary key default gen_random_uuid(),
  decision_id uuid not null references veto.decision_records(decision_id),
  user_id uuid not null references auth.users(id) on delete cascade,
  venue text not null,
  side text not null check (side in ('BUY', 'SELL')),
  order_type text not null,
  requested_notional numeric not null check (requested_notional > 0),
  filled_notional numeric not null check (filled_notional >= 0),
  average_price numeric check (average_price > 0),
  fees numeric not null default 0 check (fees >= 0),
  slippage_bps numeric,
  external_execution_reference text,
  executed_at timestamptz not null,
  source text not null,
  metadata jsonb not null default '{}'::jsonb
);

create table if not exists veto.decision_outcomes (
  outcome_id uuid primary key default gen_random_uuid(),
  decision_id uuid not null references veto.decision_records(decision_id),
  horizon text not null,
  observed_at timestamptz not null,
  future_price numeric not null check (future_price > 0),
  signed_return_bps numeric not null,
  maximum_favorable_excursion_bps numeric not null check (maximum_favorable_excursion_bps >= 0),
  maximum_adverse_excursion_bps numeric not null check (maximum_adverse_excursion_bps >= 0),
  stop_hit boolean not null,
  target_hit boolean not null,
  time_to_stop_seconds numeric check (time_to_stop_seconds >= 0),
  time_to_target_seconds numeric check (time_to_target_seconds >= 0),
  realized_volatility_bps numeric not null check (realized_volatility_bps >= 0),
  risk_adjusted_r numeric,
  source_price_reference text not null,
  calculation_version text not null,
  resolved_at timestamptz not null default now(),
  unique (decision_id, horizon, calculation_version)
);

create index if not exists decision_outcomes_analysis_idx
  on veto.decision_outcomes (horizon, resolved_at desc);

create table if not exists veto.counterfactual_outcomes (
  id uuid primary key default gen_random_uuid(),
  decision_id uuid not null references veto.decision_records(decision_id),
  outcome_id uuid not null references veto.decision_outcomes(outcome_id),
  classification text not null check (classification in (
    'TRUE_VETO', 'FALSE_VETO', 'TRUE_APPROVAL', 'FALSE_APPROVAL', 'INDETERMINATE'
  )),
  materiality_bps numeric not null default 0,
  methodology_version text not null,
  created_at timestamptz not null default now(),
  unique (decision_id, outcome_id, methodology_version)
);

create table if not exists veto.human_overrides (
  override_id uuid primary key default gen_random_uuid(),
  decision_id uuid not null references veto.decision_records(decision_id),
  user_id uuid not null references auth.users(id) on delete cascade,
  veto_decision text not null,
  user_decision text not null,
  reason text,
  recorded_at timestamptz not null default now(),
  consent_scope text not null default 'PRIVATE_DECISION_STORAGE',
  metadata jsonb not null default '{}'::jsonb
);

create table if not exists veto.decision_corrections (
  correction_id uuid primary key default gen_random_uuid(),
  decision_id uuid not null references veto.decision_records(decision_id),
  outcome_id uuid references veto.decision_outcomes(outcome_id),
  failure_classification text not null check (failure_classification in (
    'NONE', 'REGIME_CLASSIFICATION', 'DATA_QUALITY', 'UNEXPECTED_EVENT',
    'LIQUIDITY_CHANGE', 'FEATURE_WEIGHTING', 'EXECUTION', 'MODEL_UNCERTAINTY',
    'HUMAN_OVERRIDE', 'THESIS_INVALIDATION'
  )),
  context jsonb not null,
  correction_hypothesis text,
  validation_state text not null default 'UNTESTED' check (validation_state in (
    'UNTESTED', 'REGISTERED_EXPERIMENT', 'VALIDATING', 'SUPPORTED', 'REJECTED'
  )),
  experiment_id uuid references veto.experiment_registry(experiment_id),
  calculation_version text not null,
  created_at timestamptz not null default now(),
  unique (decision_id, outcome_id, calculation_version)
);

create table if not exists veto.performance_aggregates (
  id uuid primary key default gen_random_uuid(),
  aggregation_key jsonb not null,
  period tstzrange not null,
  sample_size integer not null check (sample_size >= 0),
  approval_performance jsonb not null,
  rejection_performance jsonb not null,
  false_veto_rate numeric,
  bad_trade_avoidance numeric,
  median_mfe_bps numeric,
  median_mae_bps numeric,
  uncertainty jsonb not null,
  methodology_version text not null,
  privacy_review_status text not null,
  calculated_at timestamptz not null default now(),
  unique (aggregation_key, period, methodology_version)
);

-- Private tables use owner-scoped RLS.  Runtime access is added separately and
-- service_role continues to bypass RLS according to Supabase semantics.
alter table veto.consent_records enable row level security;
alter table veto.trade_hypotheses enable row level security;
alter table veto.decision_records enable row level security;
alter table veto.decision_factors enable row level security;
alter table veto.reevaluation_conditions enable row level security;
alter table veto.user_actions enable row level security;
alter table veto.executions enable row level security;
alter table veto.decision_outcomes enable row level security;
alter table veto.counterfactual_outcomes enable row level security;
alter table veto.human_overrides enable row level security;
alter table veto.decision_corrections enable row level security;
alter table veto.performance_aggregates enable row level security;

revoke all on veto.consent_records, veto.trade_hypotheses, veto.decision_records,
  veto.decision_factors, veto.reevaluation_conditions, veto.user_actions,
  veto.executions, veto.decision_outcomes, veto.counterfactual_outcomes,
  veto.human_overrides, veto.decision_corrections, veto.performance_aggregates
from public, anon, authenticated;

grant usage on schema veto to authenticated;
grant select, insert on veto.consent_records to authenticated;
grant select, insert, update on veto.trade_hypotheses to authenticated;
grant select on veto.decision_records to authenticated;
grant select on veto.decision_factors, veto.reevaluation_conditions,
  veto.decision_outcomes, veto.counterfactual_outcomes, veto.decision_corrections
to authenticated;
grant select, insert on veto.user_actions, veto.executions, veto.human_overrides
to authenticated;

drop policy if exists consent_owner on veto.consent_records;
create policy consent_owner on veto.consent_records
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists hypothesis_owner on veto.trade_hypotheses;
create policy hypothesis_owner on veto.trade_hypotheses
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists decision_owner_read on veto.decision_records;
create policy decision_owner_read on veto.decision_records
  for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists decision_owner_insert on veto.decision_records;

drop policy if exists decision_factor_owner_read on veto.decision_factors;
create policy decision_factor_owner_read on veto.decision_factors
  for select to authenticated using (exists (
    select 1 from veto.decision_records d
    where d.decision_id = decision_factors.decision_id
      and d.user_id = (select auth.uid())
  ));

drop policy if exists reevaluation_owner_read on veto.reevaluation_conditions;
create policy reevaluation_owner_read on veto.reevaluation_conditions
  for select to authenticated using (exists (
    select 1 from veto.decision_records d
    where d.decision_id = reevaluation_conditions.decision_id
      and d.user_id = (select auth.uid())
  ));

drop policy if exists user_action_owner on veto.user_actions;
create policy user_action_owner on veto.user_actions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid()) and exists (
      select 1 from veto.decision_records d
      where d.decision_id = user_actions.decision_id
        and d.user_id = (select auth.uid())
    )
  );

drop policy if exists execution_owner on veto.executions;
create policy execution_owner on veto.executions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid()) and exists (
      select 1 from veto.decision_records d
      where d.decision_id = executions.decision_id
        and d.user_id = (select auth.uid())
    )
  );

drop policy if exists outcome_owner_read on veto.decision_outcomes;
create policy outcome_owner_read on veto.decision_outcomes
  for select to authenticated using (exists (
    select 1 from veto.decision_records d
    where d.decision_id = decision_outcomes.decision_id
      and d.user_id = (select auth.uid())
  ));

drop policy if exists counterfactual_owner_read on veto.counterfactual_outcomes;
create policy counterfactual_owner_read on veto.counterfactual_outcomes
  for select to authenticated using (exists (
    select 1 from veto.decision_records d
    where d.decision_id = counterfactual_outcomes.decision_id
      and d.user_id = (select auth.uid())
  ));

drop policy if exists override_owner on veto.human_overrides;
create policy override_owner on veto.human_overrides
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid()) and exists (
      select 1 from veto.decision_records d
      where d.decision_id = human_overrides.decision_id
        and d.user_id = (select auth.uid())
    )
  );

drop policy if exists correction_owner_read on veto.decision_corrections;
create policy correction_owner_read on veto.decision_corrections
  for select to authenticated using (exists (
    select 1 from veto.decision_records d
    where d.decision_id = decision_corrections.decision_id
      and d.user_id = (select auth.uid())
  ));

do $runtime_access$
declare
  table_name text;
begin
  if exists (select 1 from pg_roles where rolname = 'veto_intelligence_runtime') then
    foreach table_name in array array[
      'consent_records','trade_hypotheses','decision_records','decision_factors',
      'reevaluation_conditions','user_actions','executions','decision_outcomes',
      'counterfactual_outcomes','human_overrides','decision_corrections',
      'performance_aggregates'
    ] loop
      execute format('grant select, insert, update, delete on veto.%I to veto_intelligence_runtime', table_name);
      execute format('drop policy if exists runtime_all on veto.%I', table_name);
      execute format(
        'create policy runtime_all on veto.%I for all to veto_intelligence_runtime using (true) with check (true)',
        table_name
      );
    end loop;
  end if;
end
$runtime_access$;

create or replace function veto.reject_immutable_mutation()
returns trigger
language plpgsql
set search_path = pg_catalog, veto
as $$
begin
  raise exception '% is append-only; create a new version instead', tg_table_name;
end
$$;

revoke all on function veto.reject_immutable_mutation()
  from public, anon, authenticated;

drop trigger if exists consent_records_immutable on veto.consent_records;
create trigger consent_records_immutable
before update on veto.consent_records
for each row execute function veto.reject_immutable_mutation();

drop trigger if exists decision_records_immutable on veto.decision_records;
create trigger decision_records_immutable
before update on veto.decision_records
for each row execute function veto.reject_immutable_mutation();

drop trigger if exists decision_factors_immutable on veto.decision_factors;
create trigger decision_factors_immutable
before update on veto.decision_factors
for each row execute function veto.reject_immutable_mutation();

drop trigger if exists decision_outcomes_immutable on veto.decision_outcomes;
create trigger decision_outcomes_immutable
before update on veto.decision_outcomes
for each row execute function veto.reject_immutable_mutation();

drop trigger if exists counterfactual_outcomes_immutable on veto.counterfactual_outcomes;
create trigger counterfactual_outcomes_immutable
before update on veto.counterfactual_outcomes
for each row execute function veto.reject_immutable_mutation();

drop trigger if exists user_actions_immutable on veto.user_actions;
create trigger user_actions_immutable
before update on veto.user_actions
for each row execute function veto.reject_immutable_mutation();

drop trigger if exists human_overrides_immutable on veto.human_overrides;
create trigger human_overrides_immutable
before update on veto.human_overrides
for each row execute function veto.reject_immutable_mutation();

create or replace function veto.has_active_consent(p_user_id uuid, p_scope text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, veto
as $$
  select coalesce((
    select status = 'GRANTED'
    from veto.consent_records
    where user_id = p_user_id and scope = p_scope
    order by created_at desc
    limit 1
  ), false)
$$;

revoke all on function veto.has_active_consent(uuid, text)
  from public, anon, authenticated;
do $consent_grant$
begin
  if exists (select 1 from pg_roles where rolname = 'veto_intelligence_runtime') then
    grant execute on function veto.has_active_consent(uuid, text)
      to veto_intelligence_runtime;
  end if;
end
$consent_grant$;

-- Non-identifying flywheel counters are maintained transactionally. They show
-- accumulation, not model performance or causal alpha.
create table if not exists public.veto_dataset_flywheel_status (
  singleton boolean primary key default true check (singleton),
  decision_records bigint not null default 0,
  outcome_records bigint not null default 0,
  counterfactual_records bigint not null default 0,
  override_records bigint not null default 0,
  correction_records bigint not null default 0,
  last_decision_at timestamptz,
  last_outcome_at timestamptz,
  updated_at timestamptz not null default now()
);

insert into public.veto_dataset_flywheel_status(singleton)
values(true) on conflict(singleton) do nothing;
alter table public.veto_dataset_flywheel_status enable row level security;
revoke all on public.veto_dataset_flywheel_status from public, anon, authenticated;
grant select on public.veto_dataset_flywheel_status to authenticated;
drop policy if exists dataset_flywheel_authenticated_read on public.veto_dataset_flywheel_status;
create policy dataset_flywheel_authenticated_read
  on public.veto_dataset_flywheel_status for select to authenticated using (true);

create or replace function veto.bump_dataset_flywheel()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, veto, public
as $$
begin
  insert into public.veto_dataset_flywheel_status(singleton)
  values(true) on conflict(singleton) do nothing;
  if tg_table_name = 'decision_records' then
    update public.veto_dataset_flywheel_status
      set decision_records = decision_records + 1,
          last_decision_at = new.created_at,
          updated_at = now()
      where singleton;
  elsif tg_table_name = 'decision_outcomes' then
    update public.veto_dataset_flywheel_status
      set outcome_records = outcome_records + 1,
          last_outcome_at = new.resolved_at,
          updated_at = now()
      where singleton;
  elsif tg_table_name = 'counterfactual_outcomes' then
    update public.veto_dataset_flywheel_status
      set counterfactual_records = counterfactual_records + 1,
          updated_at = now()
      where singleton;
  elsif tg_table_name = 'human_overrides' then
    update public.veto_dataset_flywheel_status
      set override_records = override_records + 1,
          updated_at = now()
      where singleton;
  elsif tg_table_name = 'decision_corrections' then
    update public.veto_dataset_flywheel_status
      set correction_records = correction_records + 1,
          updated_at = now()
      where singleton;
  end if;
  return new;
end
$$;

revoke all on function veto.bump_dataset_flywheel()
  from public, anon, authenticated;

drop trigger if exists bump_flywheel_decision on veto.decision_records;
create trigger bump_flywheel_decision after insert on veto.decision_records
for each row execute function veto.bump_dataset_flywheel();
drop trigger if exists bump_flywheel_outcome on veto.decision_outcomes;
create trigger bump_flywheel_outcome after insert on veto.decision_outcomes
for each row execute function veto.bump_dataset_flywheel();
drop trigger if exists bump_flywheel_counterfactual on veto.counterfactual_outcomes;
create trigger bump_flywheel_counterfactual after insert on veto.counterfactual_outcomes
for each row execute function veto.bump_dataset_flywheel();
drop trigger if exists bump_flywheel_override on veto.human_overrides;
create trigger bump_flywheel_override after insert on veto.human_overrides
for each row execute function veto.bump_dataset_flywheel();
drop trigger if exists bump_flywheel_correction on veto.decision_corrections;
create trigger bump_flywheel_correction after insert on veto.decision_corrections
for each row execute function veto.bump_dataset_flywheel();
