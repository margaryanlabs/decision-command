-- V185: research-only factor influence proposals for shadow challengers.
--
-- Proposals are overlays for offline/shadow validation only. They cannot mutate
-- Admission weights, model specs, Bot Control, promotion state or execution.

begin;

create table if not exists veto.factor_influence_proposals (
  proposal_key text primary key,
  strategy_id text not null,
  market_regime text not null,
  proposal_state text not null check(proposal_state in (
    'SHADOW_ELIGIBLE','HOLD','REJECT'
  )),
  changes jsonb not null,
  evidence_snapshot jsonb not null,
  reason_codes text[] not null default '{}',
  requires_shadow_validation boolean not null default true
    check(requires_shadow_validation),
  requires_operator_approval boolean not null default true
    check(requires_operator_approval),
  grants_weight_mutation_authority boolean not null default false
    check(not grants_weight_mutation_authority),
  grants_execution_authority boolean not null default false
    check(not grants_execution_authority),
  methodology_version text not null default 'factor-influence-lab-v1',
  proposed_at timestamptz not null default now()
);

create index if not exists factor_influence_proposals_segment_idx
  on veto.factor_influence_proposals(strategy_id,market_regime,proposed_at desc);
create index if not exists factor_influence_proposals_state_idx
  on veto.factor_influence_proposals(proposal_state,proposed_at desc);

alter table veto.factor_influence_proposals enable row level security;
revoke all on veto.factor_influence_proposals from public,anon,authenticated;

do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert on veto.factor_influence_proposals
      to veto_intelligence_runtime;
    drop policy if exists runtime_read_insert on veto.factor_influence_proposals;
    create policy runtime_read_insert on veto.factor_influence_proposals
      for all to veto_intelligence_runtime using (true) with check (true);
  end if;
end
$runtime_access$;

comment on table veto.factor_influence_proposals is
  'Immutable research-only shadow influence proposals derived from sample-gated factor attribution and drift evidence.';
comment on column veto.factor_influence_proposals.grants_weight_mutation_authority is
  'Hard false invariant: a proposal cannot modify production model weights.';
comment on column veto.factor_influence_proposals.grants_execution_authority is
  'Hard false invariant: a proposal cannot authorize trading.';

commit;
