-- Recovered V2-V6 research/calibration/governance contract from the historical VETO backend.

create table if not exists veto.signal_outcomes (
  signal_id uuid not null references veto.signal_observations(id) on delete cascade,
  horizon text not null check (horizon in ('5s','30s','5m','30m')),
  observed_at timestamptz not null,
  entry_price double precision not null check (entry_price > 0),
  future_price double precision not null check (future_price > 0),
  signed_move_bps double precision not null,
  abs_move_bps double precision not null check (abs_move_bps >= 0),
  directional_edge_bps double precision,
  direction_correct boolean,
  evaluated_at timestamptz not null default now(),
  primary key (signal_id, horizon)
);
create index if not exists signal_outcomes_observed_at_idx on veto.signal_outcomes(observed_at desc);
create index if not exists signal_observations_model_created_idx on veto.signal_observations(model_version, created_at desc);
alter table veto.signal_observations drop constraint if exists signal_observations_action_check;
alter table veto.signal_observations add constraint signal_observations_action_check check (action = any (array['WAIT'::text,'SKIP'::text,'REDUCE_SIZE'::text,'LOWER_LEVERAGE'::text,'LIMIT_PREFERRED'::text,'DO_NOT_CHASE'::text,'EXECUTION_ACCEPTABLE'::text,'WATCH'::text,'WAIT_OR_REDUCE'::text,'SETUP_OBSERVABLE'::text]));
insert into veto.model_versions(version,status,feature_schema_version,params,notes)
values('tactical-v0.1','shadow','microstructure-v2','{"confidence_cap":0.79,"horizons":["5s","30s","5m","30m"]}'::jsonb,'Research-only tactical setup quality. No BUY/SELL outputs. Promotion requires forward-outcome calibration.')
on conflict (version) do update set status=excluded.status, params=excluded.params, notes=excluded.notes;

create table if not exists veto.calibration_summaries (
  model_version text not null, action text not null, direction text not null, horizon text not null,
  computed_at timestamptz not null default now(), n integer not null, wins integer not null default 0,
  hit_rate double precision, wilson_low double precision, wilson_high double precision, mean_edge_bps double precision,
  median_edge_bps double precision, p10_edge_bps double precision, mean_abs_move_bps double precision,
  status text not null check (status = any (array['INSUFFICIENT'::text,'OBSERVED'::text,'EARLY'::text,'PROMISING'::text,'REJECT'::text,'ELIGIBLE'::text])),
  eligible_for_review boolean not null default false,
  primary key(model_version,action,direction,horizon)
);
alter table veto.calibration_summaries enable row level security;
revoke all on table veto.calibration_summaries from anon, authenticated;
create index if not exists calibration_summaries_status_idx on veto.calibration_summaries(model_version,status,eligible_for_review);

create table if not exists public.veto_model_governance_latest (
  model_version text primary key, computed_at timestamptz not null default now(), model_status text not null, review_status text not null,
  total_groups integer not null default 0, eligible_groups integer not null default 0, total_observations integer not null default 0,
  best_horizon text, best_direction text, best_action text, best_hit_rate double precision, best_wilson_low double precision,
  best_mean_edge_bps double precision, reasons jsonb not null default '[]'::jsonb
);
alter table public.veto_model_governance_latest enable row level security;
drop policy if exists veto_model_governance_read on public.veto_model_governance_latest;
create policy veto_model_governance_read on public.veto_model_governance_latest for select to anon, authenticated using (true);
revoke insert, update, delete, truncate, references, trigger on public.veto_model_governance_latest from anon, authenticated;
grant select on public.veto_model_governance_latest to anon, authenticated;

create table if not exists veto.regime_calibration_summaries (
  model_version text not null, regime text not null, action text not null, direction text not null, horizon text not null,
  computed_at timestamptz not null default now(), n integer not null, hit_rate double precision, wilson_low double precision,
  mean_edge_bps double precision, p10_edge_bps double precision, status text not null,
  primary key(model_version,regime,action,direction,horizon)
);
alter table veto.regime_calibration_summaries enable row level security;
revoke all on table veto.regime_calibration_summaries from anon, authenticated;
create table if not exists veto.feature_attribution_summaries (
  model_version text not null, feature_name text not null, direction text not null, horizon text not null,
  computed_at timestamptz not null default now(), n integer not null, pearson_r double precision,
  top_bottom_edge_spread_bps double precision, status text not null,
  primary key(model_version,feature_name,direction,horizon)
);
alter table veto.feature_attribution_summaries enable row level security;
revoke all on table veto.feature_attribution_summaries from anon, authenticated;
alter table public.veto_model_governance_latest add column if not exists best_regime text;

create table if not exists veto.validation_summaries (
  model_version text not null, action text not null, direction text not null, horizon text not null,
  computed_at timestamptz not null default now(), walk_forward_folds int not null default 0,
  walk_forward_mean_edge_bps double precision, walk_forward_hit_rate double precision, decay_status text,
  recent_edge_bps double precision, prior_edge_bps double precision, retention_ratio double precision,
  median_mfe_bps double precision, median_mae_bps double precision,
  primary key (model_version, action, direction, horizon)
);
alter table veto.validation_summaries enable row level security;
revoke all on veto.validation_summaries from anon, authenticated;
create table if not exists veto.feature_interaction_summaries (
  model_version text not null, horizon text not null, direction text not null, feature_a text not null, feature_b text not null,
  computed_at timestamptz not null default now(), n int not null default 0, high_high_edge_bps double precision,
  low_low_edge_bps double precision, spread_bps double precision,
  primary key (model_version, horizon, direction, feature_a, feature_b)
);
alter table veto.feature_interaction_summaries enable row level security;
revoke all on veto.feature_interaction_summaries from anon, authenticated;

alter table veto.signal_outcomes enable row level security;
revoke all on veto.signal_outcomes from anon, authenticated;

insert into veto.model_versions(version,status,feature_schema_version,params,notes)
values('tactical-v0.2-challenger','shadow','microstructure-v3','{"role":"challenger","parent":"tactical-v0.1"}'::jsonb,'Parallel shadow challenger. Never auto-promoted.')
on conflict(version) do update set status=excluded.status, params=excluded.params, notes=excluded.notes;
create table if not exists public.veto_champion_challenger_latest (
  pair_id text primary key, computed_at timestamptz not null default now(), champion_version text not null, challenger_version text not null,
  champion_status text not null, challenger_status text not null, comparison_status text not null, review_required boolean not null default false,
  champion_n integer not null default 0, challenger_n integer not null default 0, champion_oos_edge_bps double precision,
  challenger_oos_edge_bps double precision, edge_delta_bps double precision, champion_hit_rate double precision,
  challenger_hit_rate double precision, champion_decay_ratio double precision, challenger_decay_ratio double precision,
  reasons jsonb not null default '[]'::jsonb
);
alter table public.veto_champion_challenger_latest enable row level security;
revoke all on public.veto_champion_challenger_latest from anon, authenticated;
grant select on public.veto_champion_challenger_latest to anon, authenticated;
drop policy if exists veto_cc_read on public.veto_champion_challenger_latest;
create policy veto_cc_read on public.veto_champion_challenger_latest for select to anon, authenticated using (true);
insert into veto.model_versions(version,status,feature_schema_version,params,notes)
values('tactical-v0.3-liquidity','shadow','microstructure-v3','{"role":"challenger","focus":"liquidity_integrity","parent":"tactical-v0.1"}'::jsonb,'Liquidity-focused challenger in parallel shadow pool. Never auto-promoted.')
on conflict(version) do update set status=excluded.status,params=excluded.params,notes=excluded.notes;
