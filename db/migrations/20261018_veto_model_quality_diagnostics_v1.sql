-- VETO prospective model quality v1.
-- Diagnose outcomes only after frozen source-chain verification.
-- Descriptive evidence only: no auto-promotion, no trading authority.
create table if not exists public.veto_discovery_sr_quality_diagnostics (
  hypothesis_id uuid primary key references public.veto_discovery_sr_hypotheses(id),
  outcome_id uuid not null unique references public.veto_discovery_sr_outcomes(id),
  model_protocol text not null,
  symbol text not null,
  pattern text not null,
  direction text not null check(direction in ('UP','DOWN','ABSOLUTE')),
  registered_at timestamptz not null,
  target_at timestamptz not null,
  outcome_status text not null check(outcome_status in ('SUPPORTED','NOT_SUPPORTED','MISSING_FUTURE_QUOTE')),
  classification text not null check(classification in (
    'CONDITION_OBSERVED','WRONG_DIRECTION','BELOW_MOVE_THRESHOLD',
    'BELOW_ABSOLUTE_THRESHOLD','MISSING_FUTURE_RECEIPT'
  )),
  raw_source_move_pct double precision,
  scored_move_pct double precision,
  frozen_threshold_pct double precision not null check(frozen_threshold_pct>0),
  source_proof text not null default 'VERIFIED_DATABASE_CHAIN'
    check(source_proof='VERIFIED_DATABASE_CHAIN'),
  logged_at timestamptz not null default clock_timestamp(),
  research_only boolean not null default true check(research_only),
  constraint sr_diagnostic_consistency check (
    (outcome_status='SUPPORTED' and classification='CONDITION_OBSERVED'
      and raw_source_move_pct is not null and scored_move_pct>=frozen_threshold_pct)
    or (outcome_status='MISSING_FUTURE_QUOTE'
      and classification='MISSING_FUTURE_RECEIPT'
      and raw_source_move_pct is null and scored_move_pct is null)
    or (outcome_status='NOT_SUPPORTED' and scored_move_pct<frozen_threshold_pct
      and raw_source_move_pct is not null and (
       (classification='WRONG_DIRECTION' and direction in ('UP','DOWN') and scored_move_pct<=0)
       or (classification='BELOW_MOVE_THRESHOLD' and direction in ('UP','DOWN')
          and scored_move_pct>0)
       or (classification='BELOW_ABSOLUTE_THRESHOLD' and direction='ABSOLUTE')
      ))
  )
);
create index if not exists veto_discovery_sr_quality_model_time on
 public.veto_discovery_sr_quality_diagnostics(model_protocol,pattern,registered_at desc);
alter table public.veto_discovery_sr_quality_diagnostics enable row level security;
revoke all on public.veto_discovery_sr_quality_diagnostics from public,anon,authenticated;
grant select on public.veto_discovery_sr_quality_diagnostics to anon,authenticated;
create policy "research diagnostics are public read only"
 on public.veto_discovery_sr_quality_diagnostics for select to anon,authenticated using(true);
create trigger veto_discovery_sr_quality_immutable
 before update or delete on public.veto_discovery_sr_quality_diagnostics
 for each row execute function public.veto_discovery_sr_immutable();

create or replace function public.veto_discovery_sr_score_quality()
returns integer language plpgsql security definer set search_path=''
as $$
declare v_count integer:=0;
begin
  if not pg_catalog.pg_try_advisory_xact_lock(4761292030) then return 0; end if;
  with candidates as (
    select h.id as hypothesis_id,o.id as outcome_id,h.protocol as model_protocol,
      h.symbol,h.pattern,h.direction,h.registered_at,h.target_at,
      o.status as outcome_status,o.observed_return_pct as raw_source_move_pct,
      o.hypothesis_move_pct as scored_move_pct,
      h.threshold_pct::double precision as frozen_threshold_pct
    from public.veto_discovery_sr_hypotheses h
    join public.veto_discovery_sr_outcomes o on o.hypothesis_id=h.id
    join public.veto_discovery_sr_case_proof proof on proof.hypothesis_id=h.id
    where proof.proof_status='VERIFIED_DATABASE_CHAIN'
      and proof.baseline_verified=true and proof.outcome_verified=true
      and o.assessed_at>=h.registered_at
      and not exists (select 1 from public.veto_discovery_sr_quality_diagnostics d
                      where d.hypothesis_id=h.id)
    order by h.registered_at asc,h.id
    limit 250
  ), classifications as (
    select c.*,
      case
        when outcome_status='MISSING_FUTURE_QUOTE' then 'MISSING_FUTURE_RECEIPT'
        when outcome_status='SUPPORTED' then 'CONDITION_OBSERVED'
        when direction='ABSOLUTE' then 'BELOW_ABSOLUTE_THRESHOLD'
        when scored_move_pct<=0 then 'WRONG_DIRECTION'
        else 'BELOW_MOVE_THRESHOLD'
      end as classification
    from candidates c
  )
  insert into public.veto_discovery_sr_quality_diagnostics(
    hypothesis_id,outcome_id,model_protocol,symbol,pattern,direction,
    registered_at,target_at,outcome_status,classification,
    raw_source_move_pct,scored_move_pct,frozen_threshold_pct
  )
  select hypothesis_id,outcome_id,model_protocol,symbol,pattern,direction,
    registered_at,target_at,outcome_status,classification,
    raw_source_move_pct,scored_move_pct,frozen_threshold_pct
  from classifications
  on conflict(hypothesis_id) do nothing;
  get diagnostics v_count=row_count;
  return v_count;
end $$;
revoke all on function public.veto_discovery_sr_score_quality() from public,anon,authenticated;

-- The current research protocol was active before this model review capability.
-- Honest state: we do NOT retroactively claim it was pre-registered by this registry.
create table if not exists public.veto_discovery_sr_model_registry (
  protocol text primary key,
  evaluation_protocol text not null,
  evidence_origin text not null check(evidence_origin in ('EXISTING_PROTOCOL','PREREGISTERED_FUTURE')),
  registered_in_registry_at timestamptz not null default clock_timestamp(),
  minimum_mature_cases integer not null check(minimum_mature_cases>=30),
  minimum_utc_weeks integer not null check(minimum_utc_weeks>=3),
  automatic_model_promotion boolean not null default false check(not automatic_model_promotion),
  description text not null,
  research_only boolean not null default true check(research_only)
);
insert into public.veto_discovery_sr_model_registry(
 protocol,evaluation_protocol,evidence_origin,minimum_mature_cases,
 minimum_utc_weeks,description
) values (
 'veto-discovery-server-forward-v1','veto-model-quality-review-v1',
 'EXISTING_PROTOCOL',30,3,
 'Existing production frozen 15m / 60m forward observations. Outcome quality monitoring only. No automatic tuning, trading or promotion.'
) on conflict(protocol) do nothing;
alter table public.veto_discovery_sr_model_registry enable row level security;
revoke all on public.veto_discovery_sr_model_registry from public,anon,authenticated;
grant select on public.veto_discovery_sr_model_registry to anon,authenticated;
create policy "public model registry is read-only"
 on public.veto_discovery_sr_model_registry for select to anon,authenticated using(true);
create trigger veto_discovery_sr_model_registry_immutable
 before update or delete on public.veto_discovery_sr_model_registry
 for each row execute function public.veto_discovery_sr_immutable();

-- Read-only per-protocol and per-anomaly summaries; counters include every
-- registered case, even those not settled, to avoid outcome selection bias.
create or replace view public.veto_discovery_sr_quality_summary
with (security_invoker=true) as
with totals as (
  select h.protocol as model_protocol,h.pattern,
    count(*)::integer as registered_cases,
    count(*) filter(where o.id is null)::integer as pending_cases,
    count(*) filter(where o.status='MISSING_FUTURE_QUOTE')::integer as missing_followups,
    count(*) filter(where o.status in ('SUPPORTED','NOT_SUPPORTED'))::integer as observed_followups,
    count(*) filter(where d.classification='CONDITION_OBSERVED')::integer as observed_conditions,
    count(*) filter(where d.classification='WRONG_DIRECTION')::integer as wrong_direction,
    count(*) filter(where d.classification='BELOW_MOVE_THRESHOLD')::integer as below_threshold,
    count(*) filter(where d.classification='BELOW_ABSOLUTE_THRESHOLD')::integer as below_absolute_threshold,
    count(*) filter(where d.classification='MISSING_FUTURE_RECEIPT')::integer as diagnosed_missing,
    count(*) filter(where o.id is not null and d.hypothesis_id is null)::integer as not_yet_diagnosed,
    count(*) filter(where p.evaluation='PAIRED')::integer as paired_controls,
    count(*) filter(where p.evaluation='PAIRED' and p.relative_move_pct>0)::integer as positive_relative_moves,
    count(distinct case when d.outcome_status in ('SUPPORTED','NOT_SUPPORTED')
      then date_trunc('week',d.registered_at at time zone 'UTC') end)::integer as observed_utc_weeks,
    count(*) filter(where d.outcome_status in ('SUPPORTED','NOT_SUPPORTED')
       and mod(extract(week from (d.registered_at at time zone 'UTC'))::integer,2)=0
    )::integer as validation_week_cases,
    count(*) filter(where d.outcome_status in ('SUPPORTED','NOT_SUPPORTED')
       and mod(extract(week from (d.registered_at at time zone 'UTC'))::integer,2)=1
    )::integer as exploration_week_cases
  from public.veto_discovery_sr_hypotheses h
  left join public.veto_discovery_sr_outcomes o on o.hypothesis_id=h.id
  left join public.veto_discovery_sr_quality_diagnostics d on d.hypothesis_id=h.id
  left join public.veto_discovery_sr_peer_benchmarks p on p.hypothesis_id=h.id
  group by h.protocol,h.pattern
)
select totals.*,
  r.evidence_origin,
  r.minimum_mature_cases,r.minimum_utc_weeks,
  case when observed_followups>=coalesce(r.minimum_mature_cases,30)
       and observed_utc_weeks>=coalesce(r.minimum_utc_weeks,3)
       and validation_week_cases>0 and exploration_week_cases>0
       and not_yet_diagnosed=0
       then 'READY_FOR_HUMAN_REVIEW'
       else 'INSUFFICIENT_EVIDENCE' end as review_status,
  false as independently_validated,
  false as eligible_for_trading
from totals
left join public.veto_discovery_sr_model_registry r on r.protocol=totals.model_protocol;
revoke all on public.veto_discovery_sr_quality_summary from public,anon,authenticated;
grant select on public.veto_discovery_sr_quality_summary to anon,authenticated;

select cron.schedule('veto-discovery-quality-diagnostics-minute','* * * * *',
 'select public.veto_discovery_sr_score_quality()');
