-- Versioned freshness provenance for the multimodel sensor layer.
-- Existing FRESH/STALE/MISSING remains intact for backwards compatibility.
-- generated_at is nullable by design: it is populated only when a model/provider
-- actually supplies a generation timestamp; observed_at remains the ingestion fact.

alter table veto.multimodel_evidence
  add column if not exists generated_at timestamptz;

comment on column veto.multimodel_evidence.generated_at is
  'Provider-supplied model generation time; NULL means unavailable, never inferred from ingestion time.';

create index if not exists multimodel_evidence_instrument_provider_time_idx
  on veto.multimodel_evidence (instrument_id, provider, observed_at desc);

alter table public.veto_multimodel_provider_freshness_latest
  add column if not exists generated_at timestamptz,
  add column if not exists freshness_state_v2 text,
  add column if not exists freshness_weight numeric;

alter table public.veto_multimodel_provider_freshness_latest
  drop constraint if exists veto_multimodel_provider_freshness_latest_freshness_state_v2_check,
  drop constraint if exists veto_multimodel_provider_freshness_latest_freshness_weight_check,
  add constraint veto_multimodel_provider_freshness_latest_freshness_state_v2_check
    check (freshness_state_v2 is null or freshness_state_v2 in (
      'LIVE','AGING','STALE','EXPIRED','UNAVAILABLE'
    )),
  add constraint veto_multimodel_provider_freshness_latest_freshness_weight_check
    check (freshness_weight is null or freshness_weight between 0 and 1);

comment on column public.veto_multimodel_provider_freshness_latest.freshness_state_v2 is
  'Versioned state: LIVE, AGING, STALE, EXPIRED, or UNAVAILABLE. Legacy freshness_state is retained.';
comment on column public.veto_multimodel_provider_freshness_latest.freshness_weight is
  'Versioned consensus factor: 1 through half TTL, linear decay to .25 at TTL, 0 after TTL.';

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
           e.model_version,e.signal_name,e.observed_at,e.generated_at,e.direction_score,
           e.confidence,e.uncertainty,e.horizon,e.evidence_reference
      from grid g
      left join lateral (
        select m.model_version,m.signal_name,m.observed_at,m.generated_at,m.direction_score,
               m.confidence,m.uncertainty,m.horizon,m.evidence_reference
          from veto.multimodel_evidence m
         where m.instrument_id=g.instrument_id
           and upper(m.provider)=g.provider
         order by m.observed_at desc
         limit 1
      ) e on true
  ),
  enriched as (
    select *,
      case
        when observed_at is null then null
        else greatest(0,floor(extract(epoch from (now()-observed_at)))::bigint)
      end as age_seconds
    from latest
  ),
  prepared as (
    select *,
      case
        when observed_at is null then 'MISSING'
        when age_seconds > ttl_seconds then 'STALE'
        else 'FRESH'
      end as freshness_state,
      case
        when observed_at is null then 'UNAVAILABLE'
        when age_seconds <= ttl_seconds / 2 then 'LIVE'
        when age_seconds <= ttl_seconds then 'AGING'
        when age_seconds <= ttl_seconds * 3 then 'STALE'
        else 'EXPIRED'
      end as freshness_state_v2,
      case
        when observed_at is null or age_seconds > ttl_seconds then 0::numeric
        when age_seconds <= ttl_seconds / 2 then 1::numeric
        else round(
          1::numeric - (
            0.75::numeric * (
              (age_seconds - (ttl_seconds / 2)::numeric) /
              (ttl_seconds / 2)::numeric
            )
          ),
          6
        )
      end as freshness_weight,
      (
        observed_at is not null
        and age_seconds <= ttl_seconds
        and direction_score is not null
        and confidence >= 35
      ) as consensus_eligible,
      case
        when observed_at is null then array['NO_EVIDENCE']::text[]
        when age_seconds > ttl_seconds * 3 then array['EVIDENCE_EXPIRED']::text[]
        when age_seconds > ttl_seconds then array['EVIDENCE_TTL_EXCEEDED']::text[]
        when direction_score is null then array['NON_DIRECTIONAL_EVIDENCE']::text[]
        when confidence < 35 then array['LOW_CONFIDENCE']::text[]
        when age_seconds > ttl_seconds / 2
          then array['ROLLING_CONSENSUS_AGING_DOWNWEIGHTED']::text[]
        else array['ROLLING_CONSENSUS_ELIGIBLE']::text[]
      end as reason_codes
    from enriched
  )
  insert into public.veto_multimodel_provider_freshness_latest(
    instrument_id,provider,model_version,signal_name,observed_at,generated_at,age_seconds,
    ttl_seconds,freshness_state,freshness_state_v2,freshness_weight,direction_score,
    confidence,uncertainty,horizon,evidence_reference,consensus_eligible,
    required_provider,reason_codes,checked_at
  )
  select instrument_id,provider,model_version,signal_name,observed_at,generated_at,age_seconds,
         ttl_seconds,freshness_state,freshness_state_v2,freshness_weight,direction_score,
         confidence,uncertainty,horizon,evidence_reference,consensus_eligible,
         required_provider,reason_codes,now()
    from prepared
  on conflict(instrument_id,provider) do update set
    model_version=excluded.model_version,
    signal_name=excluded.signal_name,
    observed_at=excluded.observed_at,
    generated_at=excluded.generated_at,
    age_seconds=excluded.age_seconds,
    ttl_seconds=excluded.ttl_seconds,
    freshness_state=excluded.freshness_state,
    freshness_state_v2=excluded.freshness_state_v2,
    freshness_weight=excluded.freshness_weight,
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
