-- V78 Trade Admission read model
-- Publishes market-level admission evidence only. Private portfolio inputs remain
-- outside this table and are applied locally by the authenticated preflight layer.

create table if not exists public.veto_trade_admission_latest (
  symbol text not null,
  direction text not null check (direction in ('long', 'short')),
  event_ts timestamptz not null,
  action text not null,
  candidate_action text not null,
  score numeric not null,
  confidence numeric not null,
  net_edge_bps numeric,
  required_edge_bps numeric not null,
  evidence_coverage numeric not null,
  hard_vetoes text[] not null default '{}',
  review_reasons text[] not null default '{}',
  factors jsonb not null default '{}'::jsonb,
  reevaluate_when text[] not null default '{}',
  external_context jsonb not null default '{}'::jsonb,
  model_version text not null,
  expires_at timestamptz not null,
  primary key (symbol, direction)
);

create index if not exists idx_veto_trade_admission_latest_event
  on public.veto_trade_admission_latest(event_ts desc);

alter table public.veto_trade_admission_latest enable row level security;
revoke all on public.veto_trade_admission_latest from anon, authenticated;
grant select on public.veto_trade_admission_latest to anon, authenticated;
drop policy if exists veto_trade_admission_read on public.veto_trade_admission_latest;
create policy veto_trade_admission_read
  on public.veto_trade_admission_latest
  for select to anon, authenticated
  using (true);

create or replace function veto.sync_trade_admission_readmodel()
returns trigger
language plpgsql
security definer
set search_path=public,veto
as $$
begin
  if new.signal_type <> 'trade_admission' then
    return new;
  end if;

  insert into public.veto_trade_admission_latest(
    symbol,
    direction,
    event_ts,
    action,
    candidate_action,
    score,
    confidence,
    net_edge_bps,
    required_edge_bps,
    evidence_coverage,
    hard_vetoes,
    review_reasons,
    factors,
    reevaluate_when,
    external_context,
    model_version,
    expires_at
  ) values (
    new.symbol,
    lower(new.direction),
    new.created_at,
    new.action,
    coalesce(new.evidence->>'candidate_decision', new.action),
    new.score,
    new.confidence,
    (new.evidence->>'net_edge_bps')::numeric,
    coalesce((new.evidence->>'required_edge_bps')::numeric, 0),
    coalesce((new.evidence->>'coverage')::numeric, 0),
    coalesce(array(select jsonb_array_elements_text(coalesce(new.evidence->'hard_vetoes', '[]'::jsonb))), '{}'),
    coalesce(array(select jsonb_array_elements_text(coalesce(new.evidence->'review_reasons', '[]'::jsonb))), '{}'),
    coalesce(new.evidence->'factors', '{}'::jsonb),
    coalesce(array(select jsonb_array_elements_text(coalesce(new.evidence->'reevaluate_when', '[]'::jsonb))), '{}'),
    coalesce(new.evidence->'external_context', '{}'::jsonb),
    new.model_version,
    new.expires_at
  )
  on conflict(symbol, direction) do update set
    event_ts=excluded.event_ts,
    action=excluded.action,
    candidate_action=excluded.candidate_action,
    score=excluded.score,
    confidence=excluded.confidence,
    net_edge_bps=excluded.net_edge_bps,
    required_edge_bps=excluded.required_edge_bps,
    evidence_coverage=excluded.evidence_coverage,
    hard_vetoes=excluded.hard_vetoes,
    review_reasons=excluded.review_reasons,
    factors=excluded.factors,
    reevaluate_when=excluded.reevaluate_when,
    external_context=excluded.external_context,
    model_version=excluded.model_version,
    expires_at=excluded.expires_at
  where excluded.event_ts >= public.veto_trade_admission_latest.event_ts;

  return new;
end $$;

revoke all on function veto.sync_trade_admission_readmodel() from public, anon, authenticated;

drop trigger if exists trg_veto_trade_admission_readmodel on veto.signal_observations;
create trigger trg_veto_trade_admission_readmodel
after insert or update on veto.signal_observations
for each row execute function veto.sync_trade_admission_readmodel();

insert into public.veto_trade_admission_latest(
  symbol,
  direction,
  event_ts,
  action,
  candidate_action,
  score,
  confidence,
  net_edge_bps,
  required_edge_bps,
  evidence_coverage,
  hard_vetoes,
  review_reasons,
  factors,
  reevaluate_when,
  external_context,
  model_version,
  expires_at
)
select distinct on (symbol, lower(direction))
  symbol,
  lower(direction),
  created_at,
  action,
  coalesce(evidence->>'candidate_decision', action),
  score,
  confidence,
  (evidence->>'net_edge_bps')::numeric,
  coalesce((evidence->>'required_edge_bps')::numeric, 0),
  coalesce((evidence->>'coverage')::numeric, 0),
  coalesce(array(select jsonb_array_elements_text(coalesce(evidence->'hard_vetoes', '[]'::jsonb))), '{}'),
  coalesce(array(select jsonb_array_elements_text(coalesce(evidence->'review_reasons', '[]'::jsonb))), '{}'),
  coalesce(evidence->'factors', '{}'::jsonb),
  coalesce(array(select jsonb_array_elements_text(coalesce(evidence->'reevaluate_when', '[]'::jsonb))), '{}'),
  coalesce(evidence->'external_context', '{}'::jsonb),
  model_version,
  expires_at
from veto.signal_observations
where signal_type = 'trade_admission'
  and lower(direction) in ('long', 'short')
order by symbol, lower(direction), created_at desc
on conflict(symbol, direction) do update set
  event_ts=excluded.event_ts,
  action=excluded.action,
  candidate_action=excluded.candidate_action,
  score=excluded.score,
  confidence=excluded.confidence,
  net_edge_bps=excluded.net_edge_bps,
  required_edge_bps=excluded.required_edge_bps,
  evidence_coverage=excluded.evidence_coverage,
  hard_vetoes=excluded.hard_vetoes,
  review_reasons=excluded.review_reasons,
  factors=excluded.factors,
  reevaluate_when=excluded.reevaluate_when,
  external_context=excluded.external_context,
  model_version=excluded.model_version,
  expires_at=excluded.expires_at
where excluded.event_ts >= public.veto_trade_admission_latest.event_ts;

