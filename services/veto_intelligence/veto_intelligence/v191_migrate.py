from __future__ import annotations

import asyncio
import os

import asyncpg

MIGRATION_NAME = "v191_multimodel_intelligence"

SQL = r"""
begin;

create schema if not exists veto;

create table if not exists veto.multimodel_evidence (
  evidence_id uuid primary key default gen_random_uuid(),
  instrument_id text not null,
  observed_at timestamptz not null,
  provider text not null,
  model_version text not null,
  signal_name text not null,
  direction_score numeric check(direction_score is null or (direction_score >= -1 and direction_score <= 1)),
  confidence numeric not null check(confidence >= 0 and confidence <= 100),
  uncertainty numeric check(uncertainty is null or (uncertainty >= 0 and uncertainty <= 1)),
  horizon text not null,
  evidence_reference text not null,
  metadata jsonb not null default '{}'::jsonb check(jsonb_typeof(metadata)='object'),
  grants_decision_authority boolean not null default false check(not grants_decision_authority),
  grants_risk_authority boolean not null default false check(not grants_risk_authority),
  grants_execution_authority boolean not null default false check(not grants_execution_authority),
  methodology_version text not null default 'multimodel-evidence-v1',
  created_at timestamptz not null default now(),
  unique(instrument_id, observed_at, provider, signal_name, evidence_reference)
);

create table if not exists veto.multimodel_disagreement_assessments (
  assessment_key text primary key,
  instrument_id text not null,
  observed_at timestamptz not null,
  state text not null check(state in ('READY','DEGRADED','INSUFFICIENT')),
  disagreement_score numeric not null check(disagreement_score >= 0 and disagreement_score <= 100),
  consensus_direction numeric check(consensus_direction is null or (consensus_direction >= -1 and consensus_direction <= 1)),
  active_providers text[] not null default '{}',
  missing_providers text[] not null default '{}',
  reason_codes text[] not null default '{}',
  source_evidence_ids uuid[] not null default '{}',
  grants_decision_authority boolean not null default false check(not grants_decision_authority),
  grants_risk_authority boolean not null default false check(not grants_risk_authority),
  grants_execution_authority boolean not null default false check(not grants_execution_authority),
  methodology_version text not null default 'multimodel-evidence-v1',
  created_at timestamptz not null default now()
);

create table if not exists veto.adversarial_council_assessments (
  assessment_key text primary key,
  instrument_id text not null,
  observed_at timestamptz not null,
  state text not null check(state in ('READY','SPLIT','RISK_BLOCK','INSUFFICIENT')),
  consensus_direction numeric check(consensus_direction is null or (consensus_direction >= -1 and consensus_direction <= 1)),
  directional_spread numeric not null check(directional_spread >= 0 and directional_spread <= 2),
  blocking_roles text[] not null default '{}',
  role_scores jsonb not null default '{}'::jsonb check(jsonb_typeof(role_scores)='object'),
  reason_codes text[] not null default '{}',
  grants_decision_authority boolean not null default false check(not grants_decision_authority),
  grants_risk_authority boolean not null default false check(not grants_risk_authority),
  grants_execution_authority boolean not null default false check(not grants_execution_authority),
  methodology_version text not null default 'adversarial-council-v1',
  created_at timestamptz not null default now()
);

create index if not exists multimodel_evidence_instrument_time_idx
  on veto.multimodel_evidence(instrument_id, observed_at desc);
create index if not exists multimodel_evidence_provider_time_idx
  on veto.multimodel_evidence(provider, observed_at desc);
create index if not exists multimodel_disagreement_instrument_time_idx
  on veto.multimodel_disagreement_assessments(instrument_id, observed_at desc);
create index if not exists adversarial_council_instrument_time_idx
  on veto.adversarial_council_assessments(instrument_id, observed_at desc);

alter table veto.multimodel_evidence enable row level security;
alter table veto.multimodel_disagreement_assessments enable row level security;
alter table veto.adversarial_council_assessments enable row level security;

revoke all on veto.multimodel_evidence,
              veto.multimodel_disagreement_assessments,
              veto.adversarial_council_assessments
  from public,anon,authenticated;

do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert on veto.multimodel_evidence,
                           veto.multimodel_disagreement_assessments,
                           veto.adversarial_council_assessments
      to veto_intelligence_runtime;
  end if;
end
$runtime_access$;

comment on table veto.multimodel_evidence is
  'Read-only-to-decision specialized model evidence. No trading authority.';
comment on table veto.multimodel_disagreement_assessments is
  'Cross-model consensus/disagreement evidence. No direct execution authority.';
comment on table veto.adversarial_council_assessments is
  'Adversarial review evidence with hard no-authority invariants.';

commit;
"""


async def run() -> None:
    dsn = (os.getenv("VETO_DB_URL") or "").strip()
    if not dsn:
        raise RuntimeError("VETO_DB_URL is required for V191 migration")
    conn = await asyncpg.connect(dsn, command_timeout=60)
    try:
        await conn.execute(SQL)
        missing = [
            name
            for name in (
                "veto.multimodel_evidence",
                "veto.multimodel_disagreement_assessments",
                "veto.adversarial_council_assessments",
            )
            if not await conn.fetchval("select to_regclass($1)", name)
        ]
        if missing:
            raise RuntimeError(f"V191 migration verification failed: {', '.join(missing)}")
        print(f"{MIGRATION_NAME}: applied and verified")
    finally:
        await conn.close()


def main() -> None:
    asyncio.run(run())


if __name__ == "__main__":
    main()
