-- V184: narrow authenticated read surface for research-only Factor Intelligence.
--
-- No raw model weights, private account data or execution authority is exposed.

begin;

create or replace function public.veto_factor_intelligence()
returns table (
  factor text,
  market_regime text,
  strategy_id text,
  sample_n integer,
  mean_signed_contribution numeric,
  mean_realized_net_edge_bps numeric,
  aligned_edge_bps numeric,
  adverse_edge_bps numeric,
  directional_accuracy numeric,
  factor_health text,
  drift_state text,
  directional_accuracy_change numeric,
  aligned_edge_change_bps numeric,
  adverse_edge_change_bps numeric,
  drift_reason_codes text[],
  performance_computed_at timestamptz,
  drift_assessed_at timestamptz,
  evidence_class text,
  grants_weight_mutation_authority boolean,
  grants_execution_authority boolean
)
language plpgsql
stable
security definer
set search_path=public,veto
as $$
begin
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  return query
  with latest_drift as (
    select distinct on (d.factor,d.market_regime,d.strategy_id)
      d.factor,d.market_regime,d.strategy_id,d.state,
      d.directional_accuracy_change,d.aligned_edge_change_bps,
      d.adverse_edge_change_bps,d.reason_codes,d.assessed_at
    from veto.decision_factor_drift_assessments d
    order by d.factor,d.market_regime,d.strategy_id,d.assessed_at desc
  )
  select
    p.factor,
    p.market_regime,
    p.strategy_id,
    p.n,
    p.mean_signed_contribution,
    p.mean_realized_net_edge_bps,
    p.aligned_edge_bps,
    p.adverse_edge_bps,
    p.directional_accuracy,
    p.health,
    coalesce(d.state,'INSUFFICIENT'),
    d.directional_accuracy_change,
    d.aligned_edge_change_bps,
    d.adverse_edge_change_bps,
    coalesce(d.reason_codes,'{}'::text[]),
    p.computed_at,
    d.assessed_at,
    p.evidence_class,
    false,
    false
  from veto.decision_factor_performance p
  left join latest_drift d
    on d.factor=p.factor
   and d.market_regime=p.market_regime
   and d.strategy_id=p.strategy_id
  order by
    case p.health
      when 'EDGE_DESTROYING' then 0
      when 'EDGE_CREATING' then 1
      when 'NEUTRAL' then 2
      else 3
    end,
    p.n desc,
    p.factor;
end;
$$;

revoke all on function public.veto_factor_intelligence() from public,anon;
grant execute on function public.veto_factor_intelligence() to authenticated;

comment on function public.veto_factor_intelligence() is
  'Authenticated research-only Factor Intelligence. Exposes factor health/drift evidence but never raw weights or execution authority.';

commit;
