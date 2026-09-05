-- V33 Governance Read-Models
-- Historical, greenfield-safe transition from public views to ordinary RLS read-model tables.

-- V7-V16 created these as views. A clean bootstrap must remove them before creating tables.
drop view if exists public.veto_shadow_enrollments_latest;
drop view if exists public.veto_shadow_review_packs_latest;
drop view if exists public.veto_comparison_sessions_latest;
drop view if exists public.veto_promotion_reviews_latest;

create table public.veto_shadow_enrollments_latest (
  shadow_version text primary key,
  research_version text not null,
  parent_version text not null,
  approved_by text not null,
  approved_at timestamptz not null,
  status text not null,
  source_features text[] not null default '{}',
  evidence_n integer,
  net_edge_bps numeric,
  q_value numeric,
  observation_budget integer not null default 0,
  expires_at timestamptz,
  paused_reason text,
  observations_used bigint not null default 0
);
create table public.veto_shadow_review_packs_latest (
  shadow_version text primary key,
  generated_at timestamptz not null,
  status text not null,
  recommendation text not null,
  observations integer not null default 0,
  mean_oos_edge_bps numeric,
  hit_rate numeric,
  wilson_low numeric,
  walk_forward_edge_bps numeric,
  walk_forward_hit_rate numeric,
  median_mfe_bps numeric,
  median_mae_bps numeric,
  decay_status text,
  stable_regimes integer not null default 0,
  reasons jsonb not null default '[]'::jsonb
);
create table public.veto_promotion_reviews_latest (
  id uuid primary key,
  shadow_version text not null,
  status text not null,
  opened_by text not null,
  opened_at timestamptz not null,
  decided_by text,
  decided_at timestamptz,
  decision_note text,
  observations integer,
  mean_oos_edge_bps numeric,
  hit_rate numeric,
  wilson_low numeric,
  walk_forward_edge_bps numeric,
  stable_regimes integer
);
create table public.veto_comparison_sessions_latest (
  id uuid primary key,
  champion_version text not null,
  challenger_version text not null,
  opened_by text not null,
  opened_at timestamptz not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  minimum_pairs integer not null,
  locked_horizons text[] not null default '{}',
  status text not null,
  cancellation_reason text,
  results jsonb not null default '[]'::jsonb
);

alter table public.veto_shadow_enrollments_latest enable row level security;
alter table public.veto_shadow_review_packs_latest enable row level security;
alter table public.veto_promotion_reviews_latest enable row level security;
alter table public.veto_comparison_sessions_latest enable row level security;
revoke all on public.veto_shadow_enrollments_latest, public.veto_shadow_review_packs_latest, public.veto_promotion_reviews_latest, public.veto_comparison_sessions_latest from public, anon, authenticated;
grant select on public.veto_shadow_enrollments_latest, public.veto_shadow_review_packs_latest, public.veto_promotion_reviews_latest, public.veto_comparison_sessions_latest to anon, authenticated;
create policy veto_shadow_enrollments_read on public.veto_shadow_enrollments_latest for select to anon,authenticated using (true);
create policy veto_shadow_review_packs_read on public.veto_shadow_review_packs_latest for select to anon,authenticated using (true);
create policy veto_promotion_reviews_read on public.veto_promotion_reviews_latest for select to anon,authenticated using (true);
create policy veto_comparison_sessions_read on public.veto_comparison_sessions_latest for select to anon,authenticated using (true);

create or replace function veto.sync_shadow_enrollment_readmodel() returns trigger language plpgsql security definer set search_path=public,veto as $$
begin
 insert into public.veto_shadow_enrollments_latest(shadow_version,research_version,parent_version,approved_by,approved_at,status,source_features,evidence_n,net_edge_bps,q_value,observation_budget,expires_at,paused_reason,observations_used)
 values(new.shadow_version,new.research_version,new.parent_version,new.approved_by,new.approved_at,new.status,new.source_features,(new.evidence_snapshot->>'evidence_n')::integer,(new.evidence_snapshot->>'net_edge_bps')::numeric,(new.evidence_snapshot->>'q_value')::numeric,new.observation_budget,new.expires_at,new.paused_reason,(select count(*) from veto.signal_observations s where s.model_version=new.shadow_version))
 on conflict(shadow_version) do update set research_version=excluded.research_version,parent_version=excluded.parent_version,approved_by=excluded.approved_by,approved_at=excluded.approved_at,status=excluded.status,source_features=excluded.source_features,evidence_n=excluded.evidence_n,net_edge_bps=excluded.net_edge_bps,q_value=excluded.q_value,observation_budget=excluded.observation_budget,expires_at=excluded.expires_at,paused_reason=excluded.paused_reason,observations_used=excluded.observations_used;
 return new;
end $$;

create or replace function veto.bump_shadow_observation_readmodel() returns trigger language plpgsql security definer set search_path=public,veto as $$
begin
 update public.veto_shadow_enrollments_latest set observations_used=observations_used+1 where shadow_version=new.model_version;
 return new;
end $$;

create or replace function veto.sync_shadow_review_pack_readmodel() returns trigger language plpgsql security definer set search_path=public,veto as $$
begin
 insert into public.veto_shadow_review_packs_latest values(new.shadow_version,new.generated_at,new.status,new.recommendation,new.observations,new.mean_oos_edge_bps,new.hit_rate,new.wilson_low,new.walk_forward_edge_bps,new.walk_forward_hit_rate,new.median_mfe_bps,new.median_mae_bps,new.decay_status,new.stable_regimes,new.reasons)
 on conflict(shadow_version) do update set generated_at=excluded.generated_at,status=excluded.status,recommendation=excluded.recommendation,observations=excluded.observations,mean_oos_edge_bps=excluded.mean_oos_edge_bps,hit_rate=excluded.hit_rate,wilson_low=excluded.wilson_low,walk_forward_edge_bps=excluded.walk_forward_edge_bps,walk_forward_hit_rate=excluded.walk_forward_hit_rate,median_mfe_bps=excluded.median_mfe_bps,median_mae_bps=excluded.median_mae_bps,decay_status=excluded.decay_status,stable_regimes=excluded.stable_regimes,reasons=excluded.reasons;
 return new;
end $$;

create or replace function veto.sync_promotion_review_readmodel() returns trigger language plpgsql security definer set search_path=public,veto as $$
begin
 insert into public.veto_promotion_reviews_latest(id,shadow_version,status,opened_by,opened_at,decided_by,decided_at,decision_note,observations,mean_oos_edge_bps,hit_rate,wilson_low,walk_forward_edge_bps,stable_regimes)
 values(new.id,new.shadow_version,new.status,new.opened_by,new.opened_at,new.decided_by,new.decided_at,new.decision_note,(new.review_pack_snapshot->>'observations')::integer,(new.review_pack_snapshot->>'mean_oos_edge_bps')::numeric,(new.review_pack_snapshot->>'hit_rate')::numeric,(new.review_pack_snapshot->>'wilson_low')::numeric,(new.review_pack_snapshot->>'walk_forward_edge_bps')::numeric,(new.review_pack_snapshot->>'stable_regimes')::integer)
 on conflict(id) do update set shadow_version=excluded.shadow_version,status=excluded.status,opened_by=excluded.opened_by,opened_at=excluded.opened_at,decided_by=excluded.decided_by,decided_at=excluded.decided_at,decision_note=excluded.decision_note,observations=excluded.observations,mean_oos_edge_bps=excluded.mean_oos_edge_bps,hit_rate=excluded.hit_rate,wilson_low=excluded.wilson_low,walk_forward_edge_bps=excluded.walk_forward_edge_bps,stable_regimes=excluded.stable_regimes;
 return new;
end $$;

create or replace function veto.refresh_comparison_readmodel(p_id uuid) returns void language plpgsql security definer set search_path=public,veto as $$
begin
 insert into public.veto_comparison_sessions_latest(id,champion_version,challenger_version,opened_by,opened_at,starts_at,ends_at,minimum_pairs,locked_horizons,status,cancellation_reason,results)
 select s.id,s.champion_version,s.challenger_version,s.opened_by,s.opened_at,s.starts_at,s.ends_at,s.minimum_pairs,s.locked_horizons,s.status,s.cancellation_reason,
 coalesce(jsonb_agg(jsonb_build_object('horizon',r.horizon,'matched_pairs',r.matched_pairs,'champion_mean_edge_bps',r.champion_mean_edge_bps,'challenger_mean_edge_bps',r.challenger_mean_edge_bps,'paired_advantage_bps',r.paired_advantage_bps,'challenger_pair_win_rate',r.challenger_pair_win_rate,'status',r.status,'reasons',r.reasons)) filter(where r.horizon is not null),'[]'::jsonb)
 from veto.comparison_sessions s left join veto.comparison_results r on r.session_id=s.id where s.id=p_id group by s.id
 on conflict(id) do update set champion_version=excluded.champion_version,challenger_version=excluded.challenger_version,opened_by=excluded.opened_by,opened_at=excluded.opened_at,starts_at=excluded.starts_at,ends_at=excluded.ends_at,minimum_pairs=excluded.minimum_pairs,locked_horizons=excluded.locked_horizons,status=excluded.status,cancellation_reason=excluded.cancellation_reason,results=excluded.results;
end $$;
create or replace function veto.sync_comparison_session_readmodel() returns trigger language plpgsql security definer set search_path=public,veto as $$ begin perform veto.refresh_comparison_readmodel(new.id); return new; end $$;
create or replace function veto.sync_comparison_result_readmodel() returns trigger language plpgsql security definer set search_path=public,veto as $$ begin perform veto.refresh_comparison_readmodel(new.session_id); return new; end $$;

revoke all on function veto.sync_shadow_enrollment_readmodel() from public,anon,authenticated;
revoke all on function veto.bump_shadow_observation_readmodel() from public,anon,authenticated;
revoke all on function veto.sync_shadow_review_pack_readmodel() from public,anon,authenticated;
revoke all on function veto.sync_promotion_review_readmodel() from public,anon,authenticated;
revoke all on function veto.refresh_comparison_readmodel(uuid) from public,anon,authenticated;
revoke all on function veto.sync_comparison_session_readmodel() from public,anon,authenticated;
revoke all on function veto.sync_comparison_result_readmodel() from public,anon,authenticated;

drop trigger if exists trg_veto_shadow_enrollment_readmodel on veto.shadow_enrollments;
create trigger trg_veto_shadow_enrollment_readmodel after insert or update on veto.shadow_enrollments for each row execute function veto.sync_shadow_enrollment_readmodel();
drop trigger if exists trg_veto_shadow_observation_readmodel on veto.signal_observations;
create trigger trg_veto_shadow_observation_readmodel after insert on veto.signal_observations for each row execute function veto.bump_shadow_observation_readmodel();
drop trigger if exists trg_veto_shadow_review_pack_readmodel on veto.shadow_review_packs;
create trigger trg_veto_shadow_review_pack_readmodel after insert or update on veto.shadow_review_packs for each row execute function veto.sync_shadow_review_pack_readmodel();
drop trigger if exists trg_veto_promotion_review_readmodel on veto.promotion_reviews;
create trigger trg_veto_promotion_review_readmodel after insert or update on veto.promotion_reviews for each row execute function veto.sync_promotion_review_readmodel();
drop trigger if exists trg_veto_comparison_session_readmodel on veto.comparison_sessions;
create trigger trg_veto_comparison_session_readmodel after insert or update on veto.comparison_sessions for each row execute function veto.sync_comparison_session_readmodel();
drop trigger if exists trg_veto_comparison_result_readmodel on veto.comparison_results;
create trigger trg_veto_comparison_result_readmodel after insert or update on veto.comparison_results for each row execute function veto.sync_comparison_result_readmodel();

-- Preserve existing rows during the view -> table transition.
insert into public.veto_shadow_enrollments_latest(shadow_version,research_version,parent_version,approved_by,approved_at,status,source_features,evidence_n,net_edge_bps,q_value,observation_budget,expires_at,paused_reason,observations_used)
select e.shadow_version,e.research_version,e.parent_version,e.approved_by,e.approved_at,e.status,e.source_features,(e.evidence_snapshot->>'evidence_n')::integer,(e.evidence_snapshot->>'net_edge_bps')::numeric,(e.evidence_snapshot->>'q_value')::numeric,e.observation_budget,e.expires_at,e.paused_reason,(select count(*) from veto.signal_observations s where s.model_version=e.shadow_version) from veto.shadow_enrollments e
on conflict(shadow_version) do nothing;
insert into public.veto_shadow_review_packs_latest select shadow_version,generated_at,status,recommendation,observations,mean_oos_edge_bps,hit_rate,wilson_low,walk_forward_edge_bps,walk_forward_hit_rate,median_mfe_bps,median_mae_bps,decay_status,stable_regimes,reasons from veto.shadow_review_packs on conflict(shadow_version) do nothing;
insert into public.veto_promotion_reviews_latest(id,shadow_version,status,opened_by,opened_at,decided_by,decided_at,decision_note,observations,mean_oos_edge_bps,hit_rate,wilson_low,walk_forward_edge_bps,stable_regimes)
select id,shadow_version,status,opened_by,opened_at,decided_by,decided_at,decision_note,(review_pack_snapshot->>'observations')::integer,(review_pack_snapshot->>'mean_oos_edge_bps')::numeric,(review_pack_snapshot->>'hit_rate')::numeric,(review_pack_snapshot->>'wilson_low')::numeric,(review_pack_snapshot->>'walk_forward_edge_bps')::numeric,(review_pack_snapshot->>'stable_regimes')::integer from veto.promotion_reviews on conflict(id) do nothing;
do $$ declare r record; begin for r in select id from veto.comparison_sessions loop perform veto.refresh_comparison_readmodel(r.id); end loop; end $$;
