-- V120: Institutional due-diligence evidence room.
-- Internal audit/read layer only. Does not grant execution authority.

create table if not exists veto.due_diligence_packs (
  pack_id uuid primary key default gen_random_uuid(),
  model_version text not null,
  generated_at timestamptz not null default now(),
  readiness text not null check(readiness in ('INCOMPLETE','REVIEWABLE','READY_FOR_DILIGENCE')),
  completeness_pct numeric not null check(completeness_pct between 0 and 100),
  sections jsonb not null default '[]'::jsonb,
  critical_gaps jsonb not null default '[]'::jsonb,
  methodology_version text not null default 'institutional-due-diligence-v1'
);

create index if not exists due_diligence_packs_model_time_idx
  on veto.due_diligence_packs(model_version,generated_at desc);

create or replace view veto.due_diligence_pack_latest as
select distinct on (model_version)
  pack_id,model_version,generated_at,readiness,completeness_pct,sections,critical_gaps,methodology_version
from veto.due_diligence_packs
order by model_version,generated_at desc;

alter table veto.due_diligence_packs enable row level security;
revoke all on veto.due_diligence_packs from anon, authenticated;
revoke all on veto.due_diligence_pack_latest from anon, authenticated;

comment on table veto.due_diligence_packs is
  'Versioned institutional evidence packs assembled from verified VETO research/audit artifacts; gaps remain explicit.';
