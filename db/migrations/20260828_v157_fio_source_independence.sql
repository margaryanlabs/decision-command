-- V157: FIO source-independence audit.
-- Multiple reports are not independent merely because they arrived through
-- different publishers/providers. Persist the lineage concentration used by
-- the corroborated assessment engine without exposing raw worker tables.

create table if not exists veto.intelligence_source_independence (
  assessment_id uuid primary key references veto.intelligence_assessments(assessment_id) on delete cascade,
  mission_id uuid not null references veto.intelligence_missions(mission_id) on delete cascade,
  computed_at timestamptz not null,
  methodology_version text not null,
  fresh_evidence_count integer not null check (fresh_evidence_count >= 0),
  nominal_channels integer not null check (nominal_channels >= 0),
  independent_lineages integer not null check (independent_lineages >= 0),
  effective_lineages numeric not null check (effective_lineages >= 0),
  independence_score numeric not null check (independence_score between 0 and 1),
  max_lineage_share numeric not null check (max_lineage_share between 0 and 1),
  status text not null check (status in ('NO_EVIDENCE','SINGLE_LINEAGE','CORRELATED','DIVERSE')),
  lineage_counts jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists intelligence_source_independence_mission_time_idx
  on veto.intelligence_source_independence(mission_id,computed_at desc);

alter table veto.intelligence_source_independence enable row level security;
revoke all on veto.intelligence_source_independence from anon,authenticated;

create or replace function public.veto_fio_source_independence(p_mission_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  caller uuid:=auth.uid();
  payload jsonb;
begin
  if caller is null then raise exception 'AUTHENTICATION_REQUIRED'; end if;
  if not exists(
    select 1 from veto.intelligence_missions m
    where m.mission_id=p_mission_id and m.user_id=caller
  ) then raise exception 'MISSION_NOT_FOUND_OR_NOT_OWNED'; end if;

  select jsonb_build_object(
    'assessment_id',s.assessment_id,
    'computed_at',s.computed_at,
    'methodology_version',s.methodology_version,
    'fresh_evidence_count',s.fresh_evidence_count,
    'nominal_channels',s.nominal_channels,
    'independent_lineages',s.independent_lineages,
    'effective_lineages',s.effective_lineages,
    'independence_score',s.independence_score,
    'max_lineage_share',s.max_lineage_share,
    'status',s.status,
    'lineage_counts',s.lineage_counts,
    'automatic_trade_authority',false
  ) into payload
  from veto.intelligence_source_independence s
  where s.mission_id=p_mission_id
  order by s.computed_at desc
  limit 1;

  return payload;
end;
$$;

revoke all on function public.veto_fio_source_independence(uuid) from public,anon;
grant execute on function public.veto_fio_source_independence(uuid) to authenticated;

comment on table veto.intelligence_source_independence is
  'Immutable-per-assessment audit of nominal channels versus independent upstream source lineages.';
comment on function public.veto_fio_source_independence(uuid) is
  'Owner-scoped latest FIO source-independence audit. Read-only; no trade authority.';
