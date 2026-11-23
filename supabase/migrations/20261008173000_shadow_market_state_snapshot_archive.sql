-- Research-only, append-once belief-state snapshot evidence bound to immutable decisions.
-- Does not affect the score, admission, allocation, route or execution path.
-- Apply only after reviewing the existing veto.decision_records schema/roles.

create table if not exists veto.shadow_market_state_snapshots (
    snapshot_id uuid primary key default gen_random_uuid(),
    decision_id uuid not null references veto.decision_records(decision_id) on delete cascade,
    schema_version text not null check (schema_version = 'veto-shadow-belief-snapshot-v1'),
    as_of timestamptz not null,
    feature_snapshot_reference text not null check (length(trim(feature_snapshot_reference)) > 0),
    source_lineage_references text[] not null default '{}',
    content_sha256 text not null check (content_sha256 ~ '^[a-f0-9]{64}$'),
    payload jsonb not null,
    research_status text not null default 'SHADOW' check (research_status = 'SHADOW'),
    production_decision_authority boolean not null default false
        check (production_decision_authority = false),
    recorded_at timestamptz not null default now(),
    constraint shadow_snapshot_one_per_decision_version unique (decision_id, schema_version),
    constraint shadow_snapshot_payload_integrity check (
        jsonb_typeof(payload) = 'object'
        and payload->>'research_status' = 'SHADOW'
        and payload->>'production_decision_authority' = 'false'
        and payload->>'content_sha256' = content_sha256
        and payload->>'schema_version' = schema_version
        and payload->>'decision_id' = decision_id::text
        and jsonb_typeof(payload->'states') = 'array'
        and jsonb_array_length(payload->'states') between 1 and 6
    )
);

-- Defense in depth for direct worker inserts that bypass the Python writer.
-- The source decision must already exist, and evidence must not post-date it.
create or replace function veto.validate_shadow_snapshot_append()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $body$
declare
    decision_created_at timestamptz;
    decision_feature_reference text;
begin
    select d.created_at, d.feature_snapshot_reference
      into decision_created_at, decision_feature_reference
      from veto.decision_records d
     where d.decision_id = new.decision_id;
    if not found then
        raise exception 'SHADOW_DECISION_NOT_FOUND';
    end if;
    if new.as_of > decision_created_at then
        raise exception 'SHADOW_POST_DECISION_EVIDENCE_FORBIDDEN';
    end if;
    if new.feature_snapshot_reference is distinct from decision_feature_reference then
        raise exception 'SHADOW_FEATURE_LINEAGE_MISMATCH';
    end if;
    if (new.payload->>'as_of')::timestamptz is distinct from new.as_of then
        raise exception 'SHADOW_AS_OF_PAYLOAD_MISMATCH';
    end if;
    return new;
end
$body$;

drop trigger if exists validate_shadow_snapshot_append on veto.shadow_market_state_snapshots;
create trigger validate_shadow_snapshot_append
before insert on veto.shadow_market_state_snapshots
for each row execute function veto.validate_shadow_snapshot_append();

create index if not exists shadow_market_state_snapshots_as_of_idx
    on veto.shadow_market_state_snapshots(as_of desc);

-- The connected application and anonymous clients cannot read or mutate this
-- private research table. Dedicated worker role is restricted to SELECT/INSERT.
alter table veto.shadow_market_state_snapshots enable row level security;
revoke all on veto.shadow_market_state_snapshots from public, anon, authenticated;
do $shadow_runtime_grant$
begin
    if exists (select 1 from pg_roles where rolname = 'veto_intelligence_runtime') then
        grant select, insert on veto.shadow_market_state_snapshots to veto_intelligence_runtime;
        drop policy if exists shadow_market_state_runtime_read on veto.shadow_market_state_snapshots;
        create policy shadow_market_state_runtime_read
            on veto.shadow_market_state_snapshots
            for select to veto_intelligence_runtime using (true);
        drop policy if exists shadow_market_state_runtime_insert on veto.shadow_market_state_snapshots;
        create policy shadow_market_state_runtime_insert
            on veto.shadow_market_state_snapshots
            for insert to veto_intelligence_runtime
            with check (research_status = 'SHADOW' and production_decision_authority = false);
    end if;
end
$shadow_runtime_grant$;

comment on table veto.shadow_market_state_snapshots is
    'Research-only, private, append-once, versioned horizon snapshots. No probability, decision, execution or promotion authority.';
