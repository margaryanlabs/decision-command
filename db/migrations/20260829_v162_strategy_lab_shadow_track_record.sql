-- V162: prospective Strategy Lab shadow track record.
--
-- Strategy-specific evidence is collected prospectively. Generic VETO model
-- validation is deliberately NOT relabeled as proof for a named strategy.
-- These tables have no execution authority.

create table if not exists veto.strategy_shadow_signals (
  shadow_signal_id uuid primary key default gen_random_uuid(),
  strategy_id text not null,
  strategy_family text not null,
  symbol text not null,
  feature_event_ts timestamptz not null,
  regime text not null,
  signal text not null check (signal in ('LONG','SHORT','WAIT')),
  score numeric not null check (score between 0 and 100),
  confidence numeric not null check (confidence between 0 and 1),
  reference_price numeric,
  evidence jsonb not null default '{}'::jsonb,
  methodology_version text not null default 'strategy-shadow-v1',
  created_at timestamptz not null default now(),
  unique(strategy_id,symbol,feature_event_ts,methodology_version)
);

create index if not exists strategy_shadow_signals_pending_idx
  on veto.strategy_shadow_signals(feature_event_ts,created_at)
  where signal in ('LONG','SHORT');
create index if not exists strategy_shadow_signals_strategy_idx
  on veto.strategy_shadow_signals(strategy_id,symbol,created_at desc);

create table if not exists veto.strategy_shadow_outcomes (
  outcome_id uuid primary key default gen_random_uuid(),
  shadow_signal_id uuid not null references veto.strategy_shadow_signals(shadow_signal_id) on delete restrict,
  horizon_seconds integer not null check (horizon_seconds > 0),
  observed_at timestamptz not null,
  future_price numeric not null check (future_price > 0),
  directional_edge_bps numeric not null,
  direction_correct boolean not null,
  methodology_version text not null default 'strategy-shadow-outcome-v1',
  created_at timestamptz not null default now(),
  unique(shadow_signal_id,horizon_seconds)
);

create index if not exists strategy_shadow_outcomes_signal_idx
  on veto.strategy_shadow_outcomes(shadow_signal_id,horizon_seconds);

create table if not exists veto.strategy_validation_summaries (
  strategy_id text not null,
  symbol text not null,
  horizon_seconds integer not null check (horizon_seconds > 0),
  computed_at timestamptz not null,
  prospective_samples integer not null check (prospective_samples >= 0),
  mean_edge_bps numeric,
  median_edge_bps numeric,
  edge_std_bps numeric,
  edge_t_stat numeric,
  hit_rate numeric check (hit_rate between 0 and 1),
  wilson_hit_lower numeric check (wilson_hit_lower between 0 and 1),
  recent_mean_edge_bps numeric,
  prior_mean_edge_bps numeric,
  retention_ratio numeric,
  sample_status text not null check (sample_status in ('INSUFFICIENT','OBSERVED','QUALIFIED','DECAYED')),
  qualification_reasons text[] not null default '{}',
  methodology_version text not null default 'strategy-validation-v1',
  primary key(strategy_id,symbol,horizon_seconds)
);

alter table veto.strategy_shadow_signals enable row level security;
alter table veto.strategy_shadow_outcomes enable row level security;
alter table veto.strategy_validation_summaries enable row level security;
revoke all on veto.strategy_shadow_signals,veto.strategy_shadow_outcomes,veto.strategy_validation_summaries
  from public,anon,authenticated;

do $runtime_access$
declare
  t text;
begin
  if exists(select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    foreach t in array array['strategy_shadow_signals','strategy_shadow_outcomes','strategy_validation_summaries'] loop
      execute format('grant select,insert,update on veto.%I to veto_intelligence_runtime',t);
      execute format('drop policy if exists runtime_all on veto.%I',t);
      execute format('create policy runtime_all on veto.%I for all to veto_intelligence_runtime using (true) with check (true)',t);
    end loop;
  end if;
end
$runtime_access$;

create or replace function public.veto_strategy_lab_status(p_symbol text default null)
returns jsonb
language sql
security definer
set search_path=public,veto
stable
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'strategy_id',strategy_id,
    'symbol',symbol,
    'horizon_seconds',horizon_seconds,
    'computed_at',computed_at,
    'prospective_samples',prospective_samples,
    'mean_edge_bps',mean_edge_bps,
    'median_edge_bps',median_edge_bps,
    'edge_t_stat',edge_t_stat,
    'hit_rate',hit_rate,
    'wilson_hit_lower',wilson_hit_lower,
    'recent_mean_edge_bps',recent_mean_edge_bps,
    'retention_ratio',retention_ratio,
    'sample_status',sample_status,
    'qualification_reasons',qualification_reasons,
    'prospective_only',true,
    'automatic_trade_authority',false
  ) order by strategy_id,symbol,horizon_seconds),'[]'::jsonb)
  from veto.strategy_validation_summaries
  where p_symbol is null or upper(symbol)=upper(p_symbol)
$$;

revoke all on function public.veto_strategy_lab_status(text) from public,anon;
grant execute on function public.veto_strategy_lab_status(text) to authenticated;

comment on table veto.strategy_shadow_signals is
  'Prospective strategy-specific shadow signals. They never authorize or submit orders.';
comment on table veto.strategy_shadow_outcomes is
  'Forward outcomes for prospective Strategy Lab shadow signals; no historical relabeling.';
comment on table veto.strategy_validation_summaries is
  'Evidence-gated Strategy Lab status derived only from prospective shadow outcomes.';
