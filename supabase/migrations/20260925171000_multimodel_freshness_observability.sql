-- Explicit provider freshness/readiness projection for the multimodel sensor layer.
-- This does not change inference cadence or model authority. It makes stale/missing
-- optional evidence visible and proves whether it is eligible for rolling consensus.

create table if not exists public.veto_multimodel_provider_freshness_latest (
  instrument_id text not null,
  provider text not null,
  model_version text,
  signal_name text,
  observed_at timestamptz,
  age_seconds bigint,
  ttl_seconds integer not null check (ttl_seconds > 0),
  freshness_state text not null check (freshness_state in ('FRESH','STALE','MISSING')),
  direction_score numeric,
  confidence numeric,
  uncertainty numeric,
  horizon text,
  evidence_reference text,
  consensus_eligible boolean not null default false,
  required_provider boolean not null default false,
  reason_codes text[] not null default '{}',
  checked_at timestamptz not null default now(),
  primary key (instrument_id, provider)
);

alter table public.veto_multimodel_provider_freshness_latest enable row level security;
revoke all on public.veto_multimodel_provider_freshness_latest from public, anon, authenticated;
grant select on public.veto_multimodel_provider_freshness_latest to anon, authenticated;

drop policy if exists veto_multimodel_freshness_read
  on public.veto_multimodel_provider_freshness_latest;
create policy veto_multimodel_freshness_read
  on public.veto_multimodel_provider_freshness_latest
  for select to anon, authenticated using (true);

create or replace function veto.refresh_multimodel_provider_freshness(
  p_instrument_id text default null
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public, veto
as $$
declare
  affected integer := 0;
begin
  with provider_ttls(provider, ttl_seconds, required_provider) as (
    values
      ('VETO_CORE'::text, 120::integer, true),
      ('KRONOS'::text, 900::integer, false),
      ('FINGPT'::text, 7200::integer, false)
  ),
  instruments as (
    select distinct e.instrument_id
      from veto.multimodel_evidence e
     where upper(e.provider)='VETO_CORE'
       and e.observed_at >= now()-interval '24 hours'
       and (p_instrument_id is null or e.instrument_id=p_instrument_id)
    union
    select p_instrument_id
     where p_instrument_id is not null
  ),
  grid as (
    select i.instrument_id,p.provider,p.ttl_seconds,p.required_provider
      from instruments i cross join provider_ttls p
  ),
  latest as (
    select g.instrument_id,g.provider,g.ttl_seconds,g.required_provider,
           e.model_version,e.signal_name,e.observed_at,e.direction_score,
           e.confidence,e.uncertainty,e.horizon,e.evidence_reference
      from grid g
      left join lateral (
        select m.model_version,m.signal_name,m.observed_at,m.direction_score,
               m.confidence,m.uncertainty,m.horizon,m.evidence_reference
          from veto.multimodel_evidence m
         where m.instrument_id=g.instrument_id
           and upper(m.provider)=g.provider
         order by m.observed_at desc
         limit 1
      ) e on true
  ),
  prepared as (
    select *,
      case
        when observed_at is null then 'MISSING'
        when observed_at < now()-make_interval(secs=>ttl_seconds) then 'STALE'
        else 'FRESH'
      end as freshness_state,
      case
        when observed_at is null then null
        else greatest(0,floor(extract(epoch from (now()-observed_at)))::bigint)
      end as age_seconds,
      (
        observed_at is not null
        and observed_at >= now()-make_interval(secs=>ttl_seconds)
        and direction_score is not null
        and confidence >= 35
      ) as consensus_eligible,
      case
        when observed_at is null then array['NO_EVIDENCE']::text[]
        when observed_at < now()-make_interval(secs=>ttl_seconds)
          then array['EVIDENCE_TTL_EXCEEDED']::text[]
        when direction_score is null
          then array['NON_DIRECTIONAL_EVIDENCE']::text[]
        when confidence < 35
          then array['LOW_CONFIDENCE']::text[]
        else array['ROLLING_CONSENSUS_ELIGIBLE']::text[]
      end as reason_codes
    from latest
  )
  insert into public.veto_multimodel_provider_freshness_latest(
    instrument_id,provider,model_version,signal_name,observed_at,age_seconds,
    ttl_seconds,freshness_state,direction_score,confidence,uncertainty,horizon,
    evidence_reference,consensus_eligible,required_provider,reason_codes,checked_at
  )
  select instrument_id,provider,model_version,signal_name,observed_at,age_seconds,
         ttl_seconds,freshness_state,direction_score,confidence,uncertainty,horizon,
         evidence_reference,consensus_eligible,required_provider,reason_codes,now()
    from prepared
  on conflict(instrument_id,provider) do update set
    model_version=excluded.model_version,
    signal_name=excluded.signal_name,
    observed_at=excluded.observed_at,
    age_seconds=excluded.age_seconds,
    ttl_seconds=excluded.ttl_seconds,
    freshness_state=excluded.freshness_state,
    direction_score=excluded.direction_score,
    confidence=excluded.confidence,
    uncertainty=excluded.uncertainty,
    horizon=excluded.horizon,
    evidence_reference=excluded.evidence_reference,
    consensus_eligible=excluded.consensus_eligible,
    required_provider=excluded.required_provider,
    reason_codes=excluded.reason_codes,
    checked_at=excluded.checked_at;

  get diagnostics affected = row_count;
  return affected;
end
$$;

revoke all on function veto.refresh_multimodel_provider_freshness(text)
  from public, anon, authenticated;

do $runtime_grant$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant execute on function veto.refresh_multimodel_provider_freshness(text)
      to veto_intelligence_runtime;
  end if;
end
$runtime_grant$;

select veto.refresh_multimodel_provider_freshness(null);
