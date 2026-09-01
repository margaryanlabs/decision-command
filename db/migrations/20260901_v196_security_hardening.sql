-- V196: security hardening for public multimodel evidence.
--
-- VETO LIVE needs bounded model direction/confidence context, not raw Kronos
-- trajectory/diagnostics or internal evidence lineage. Keep the public surface
-- reproducible enough for product proof while minimizing internal implementation data.

begin;

create or replace function veto.sync_multimodel_public_readmodel()
returns trigger
language plpgsql
security definer
set search_path=public,veto
as $$
begin
  insert into public.veto_multimodel_latest(
    instrument_id, provider, observed_at, model_version, signal_name,
    direction_score, confidence, uncertainty, horizon, evidence_reference, metadata
  ) values (
    new.instrument_id,
    new.provider,
    new.observed_at,
    new.model_version,
    new.signal_name,
    new.direction_score,
    new.confidence,
    new.uncertainty,
    new.horizon,
    'public:' || md5(new.evidence_reference),
    jsonb_build_object(
      'grants_decision_authority', false,
      'grants_risk_authority', false,
      'grants_execution_authority', false
    )
  )
  on conflict(instrument_id, provider) do update set
    observed_at=excluded.observed_at,
    model_version=excluded.model_version,
    signal_name=excluded.signal_name,
    direction_score=excluded.direction_score,
    confidence=excluded.confidence,
    uncertainty=excluded.uncertainty,
    horizon=excluded.horizon,
    evidence_reference=excluded.evidence_reference,
    metadata=excluded.metadata
  where excluded.observed_at >= public.veto_multimodel_latest.observed_at;
  return new;
end $$;

revoke all on function veto.sync_multimodel_public_readmodel() from public, anon, authenticated;

update public.veto_multimodel_latest
set evidence_reference = case
      when evidence_reference like 'public:%' then evidence_reference
      else 'public:' || md5(evidence_reference)
    end,
    metadata = jsonb_build_object(
      'grants_decision_authority', false,
      'grants_risk_authority', false,
      'grants_execution_authority', false
    );

comment on table public.veto_multimodel_latest is
  'Public minimal market-model evidence for VETO LIVE. Raw diagnostics, trajectories and internal lineage remain private.';

commit;
