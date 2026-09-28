-- Narrow materialized training facts for empirical admission edge.
-- The 3+ GB replay table remains the immutable evidence ledger; this table is
-- only a derived, reproducible training projection.

create table if not exists veto.admission_edge_training_facts (
  replay_id bigint primary key,
  model_version text not null,
  symbol text not null,
  event_ts timestamptz not null,
  regime text not null,
  direction text not null check (direction in ('long','short')),
  strength_bucket numeric not null,
  crowding_bucket numeric,
  positioning_bucket numeric,
  gross_bps numeric not null,
  source_resolved_at timestamptz not null,
  materialized_at timestamptz not null default now()
);

create index if not exists admission_edge_training_model_ts_idx
  on veto.admission_edge_training_facts(model_version,event_ts desc,replay_id desc);

create or replace function veto.sync_admission_edge_training_fact()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, veto
as $$
declare
  v_direction text;
  v_micro numeric;
  v_crowding numeric;
  v_macro numeric;
  v_positioning numeric;
  v_strength numeric;
begin
  if new.forward_return_bps is null or new.resolved_at is null then
    delete from veto.admission_edge_training_facts where replay_id=new.id;
    return new;
  end if;

  v_direction := lower(coalesce(new.evidence->>'candidate_direction',''));
  if v_direction not in ('long','short') then
    delete from veto.admission_edge_training_facts where replay_id=new.id;
    return new;
  end if;

  if (
    new.evidence->'hard_vetoes' is not null
    and jsonb_typeof(new.evidence->'hard_vetoes')='array'
    and jsonb_array_length(new.evidence->'hard_vetoes') > 0
  ) or (
    coalesce(new.evidence->'review_reasons','[]'::jsonb)
      ? 'DEGRADED_MARKET_DATA'
  ) then
    delete from veto.admission_edge_training_facts where replay_id=new.id;
    return new;
  end if;

  v_micro := coalesce(nullif(new.evidence#>>'{factors,microstructure}','')::numeric,0);
  v_crowding := nullif(new.evidence#>>'{factors,crowding}','')::numeric;
  v_macro := coalesce(nullif(new.evidence#>>'{factors,macro}','')::numeric,0);
  v_positioning := nullif(new.evidence#>>'{factors,positioning}','')::numeric;
  v_strength := floor((
    0.34*v_micro
    + 0.18*coalesce(v_crowding,0)
    + 0.22*v_macro
    + 0.12*coalesce(v_positioning,0)
  )/10.0)*10.0;

  insert into veto.admission_edge_training_facts(
    replay_id,model_version,symbol,event_ts,regime,direction,
    strength_bucket,crowding_bucket,positioning_bucket,gross_bps,
    source_resolved_at,materialized_at
  ) values (
    new.id,new.model_version,new.symbol,new.event_ts,new.regime,v_direction,
    v_strength,
    case when v_crowding is null then null else floor(v_crowding/10.0)*10.0 end,
    case when v_positioning is null then null else floor(v_positioning/10.0)*10.0 end,
    case when v_direction='long' then new.forward_return_bps else -new.forward_return_bps end,
    new.resolved_at,now()
  )
  on conflict(replay_id) do update set
    model_version=excluded.model_version,
    symbol=excluded.symbol,
    event_ts=excluded.event_ts,
    regime=excluded.regime,
    direction=excluded.direction,
    strength_bucket=excluded.strength_bucket,
    crowding_bucket=excluded.crowding_bucket,
    positioning_bucket=excluded.positioning_bucket,
    gross_bps=excluded.gross_bps,
    source_resolved_at=excluded.source_resolved_at,
    materialized_at=now();

  return new;
end
$$;

drop trigger if exists admission_edge_training_fact_sync
  on veto.admission_replay_snapshots;
create trigger admission_edge_training_fact_sync
after insert or update of forward_return_bps,resolved_at,evidence
on veto.admission_replay_snapshots
for each row execute function veto.sync_admission_edge_training_fact();

do $grant_runtime$
begin
  if exists(select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert,update,delete on veto.admission_edge_training_facts
      to veto_intelligence_runtime;
  end if;
end
$grant_runtime$;

update veto.legacy_model_versions
   set params = jsonb_set(
                  jsonb_set(params,'{edge_methodology}',
                    '"empirical-admission-edge-v2"'::jsonb,true),
                  '{training_model_version}',
                  '"admission-v0.3-empirical-edge"'::jsonb,true
                ),
       notes='Public market-level admission model. Empirical 5m edge self-trains from matured v0.3 replay facts; private portfolio/execution authority remains separate fail-closed gates.'
 where version='admission-v0.3-empirical-edge';

update veto.legacy_model_versions
   set params = jsonb_set(
                  jsonb_set(params,'{edge_methodology}',
                    '"empirical-admission-cohort-v2"'::jsonb,true),
                  '{training_model_version}',
                  '"admission-v0.3-empirical-edge"'::jsonb,true
                )
 where version='admission-v0.4-cohort-shadow';

update veto.model_versions
   set feature_versions=jsonb_set(
         feature_versions,'{edge}','"empirical-admission-edge-v2"'::jsonb,true
       ),
       methodology=jsonb_set(
         jsonb_set(methodology,'{training_model_version}',
           '"admission-v0.3-empirical-edge"'::jsonb,true),
         '{training_projection}',
         '"veto.admission_edge_training_facts"'::jsonb,true
       )
 where engine='trade_admission' and version='admission-v0.3-empirical-edge';

update veto.model_versions
   set feature_versions=jsonb_set(
         feature_versions,'{edge}','"empirical-admission-cohort-v2"'::jsonb,true
       ),
       methodology=jsonb_set(
         jsonb_set(methodology,'{training_model_version}',
           '"admission-v0.3-empirical-edge"'::jsonb,true),
         '{training_projection}',
         '"veto.admission_edge_training_facts"'::jsonb,true
       )
 where engine='trade_admission' and version='admission-v0.4-cohort-shadow';

comment on table veto.admission_edge_training_facts is
  'Narrow reproducible projection of eligible matured admission replay outcomes for empirical-edge training; source of truth remains admission_replay_snapshots.';
