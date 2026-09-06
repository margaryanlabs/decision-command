-- Keep the public multimodel read model synchronized with canonical VETO evidence.
-- The public projection intentionally exposes evidence only; no execution/risk authority.

begin;

create table if not exists public.veto_multimodel_latest (
  instrument_id text not null,
  provider text not null,
  observed_at timestamptz not null,
  model_version text not null,
  signal_name text not null,
  direction_score numeric,
  confidence numeric not null,
  uncertainty numeric,
  horizon text not null,
  evidence_reference text not null,
  metadata jsonb not null default '{}'::jsonb,
  primary key (instrument_id, provider)
);

create index if not exists idx_veto_multimodel_latest_observed
  on public.veto_multimodel_latest(observed_at desc);

alter table public.veto_multimodel_latest enable row level security;
revoke all on public.veto_multimodel_latest from public, anon, authenticated;
grant select on public.veto_multimodel_latest to anon, authenticated;

create or replace function veto.publish_multimodel_latest()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, veto
as $$
begin
  insert into public.veto_multimodel_latest(
    instrument_id, provider, observed_at, model_version, signal_name,
    direction_score, confidence, uncertainty, horizon, evidence_reference, metadata
  ) values (
    new.instrument_id, new.provider, new.observed_at, new.model_version, new.signal_name,
    new.direction_score, new.confidence, new.uncertainty, new.horizon, new.evidence_reference, new.metadata
  )
  on conflict (instrument_id, provider) do update set
    observed_at = excluded.observed_at,
    model_version = excluded.model_version,
    signal_name = excluded.signal_name,
    direction_score = excluded.direction_score,
    confidence = excluded.confidence,
    uncertainty = excluded.uncertainty,
    horizon = excluded.horizon,
    evidence_reference = excluded.evidence_reference,
    metadata = excluded.metadata
  where excluded.observed_at >= public.veto_multimodel_latest.observed_at;
  return new;
end
$$;

revoke all on function veto.publish_multimodel_latest() from public, anon, authenticated;

drop trigger if exists publish_multimodel_latest on veto.multimodel_evidence;
create trigger publish_multimodel_latest
after insert or update on veto.multimodel_evidence
for each row execute function veto.publish_multimodel_latest();

insert into public.veto_multimodel_latest(
  instrument_id, provider, observed_at, model_version, signal_name,
  direction_score, confidence, uncertainty, horizon, evidence_reference, metadata
)
select distinct on (instrument_id, provider)
  instrument_id, provider, observed_at, model_version, signal_name,
  direction_score, confidence, uncertainty, horizon, evidence_reference, metadata
from veto.multimodel_evidence
order by instrument_id, provider, observed_at desc
on conflict (instrument_id, provider) do update set
  observed_at = excluded.observed_at,
  model_version = excluded.model_version,
  signal_name = excluded.signal_name,
  direction_score = excluded.direction_score,
  confidence = excluded.confidence,
  uncertainty = excluded.uncertainty,
  horizon = excluded.horizon,
  evidence_reference = excluded.evidence_reference,
  metadata = excluded.metadata
where excluded.observed_at >= public.veto_multimodel_latest.observed_at;

commit;
