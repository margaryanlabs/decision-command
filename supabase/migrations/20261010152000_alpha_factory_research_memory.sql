-- VETO Alpha Factory: independent, server-only, tamper-evident RESEARCH memory.
-- Adds ONE isolated ledger table in the existing private veto schema.
-- Does not modify existing model, execution, bot, portfolio or research tables.
-- No public/anon/authenticated access or Data API exposure.
-- This is NOT cryptographically signed, external immutable storage or a trading authority.

create table if not exists veto.alpha_factory_research_memory (
  event_id bigint generated always as identity primary key,
  stream_id text not null check (stream_id ~ '^[a-z0-9][a-z0-9._:-]{2,90}$'),
  sequence_number bigint not null check (sequence_number >= 1),
  idempotency_key text not null check (idempotency_key ~ '^[A-Za-z0-9_.:-]{12,160}$'),
  event_kind text not null check (event_kind in (
    'LAB_INITIALIZED', 'HYPOTHESIS_PROPOSED', 'DATASET_OBSERVED',
    'EXPERIMENT_REPORTED', 'NEGATIVE_CONTROL', 'ADVERSARIAL_REVIEW',
    'FORWARD_REFERENCE', 'FORWARD_OUTCOME', 'FALSIFICATION',
    'SOURCE_UNAVAILABLE', 'REPLICATION_REVIEW'
  )),
  hypothesis_id text not null check (char_length(hypothesis_id) between 3 and 128),
  dataset_sha256 text check (dataset_sha256 is null or dataset_sha256 ~ '^[a-f0-9]{64}$'),
  payload jsonb not null check (
    jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 65536
  ),
  observed_at timestamptz not null default pg_catalog.clock_timestamp(),
  prev_sha256 text not null check (prev_sha256 ~ '^[a-f0-9]{64}$'),
  row_sha256 text not null check (row_sha256 ~ '^[a-f0-9]{64}$'),
  authority text not null default 'RESEARCH_ONLY' check (authority = 'RESEARCH_ONLY'),
  allows_execution boolean not null default false check (allows_execution = false),
  allows_promotion boolean not null default false check (allows_promotion = false),
  unique (stream_id, sequence_number),
  unique (stream_id, idempotency_key)
);

comment on table veto.alpha_factory_research_memory is
  'Private, chained append-only science event receipts. Tamper-evident subject to DB owner privileges, NOT a paper broker, not validated alpha, never trading authority.';

create index if not exists alpha_research_memory_stream_latest_idx
  on veto.alpha_factory_research_memory(stream_id, event_id desc);
create index if not exists alpha_research_memory_hypothesis_latest_idx
  on veto.alpha_factory_research_memory(hypothesis_id, event_id desc);

create or replace function veto.alpha_factory_research_memory_insert()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  previous_sequence bigint;
  previous_hash text;
begin
  -- Serialize writers by experiment stream, preventing concurrent forks.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.stream_id, 219409::bigint)
  );
  select e.sequence_number, e.row_sha256
  into previous_sequence, previous_hash
  from veto.alpha_factory_research_memory e
  where e.stream_id = new.stream_id
  order by e.sequence_number desc
  limit 1;

  -- User input cannot fake sequence number, predecessor, clock, authority, or digest.
  new.sequence_number := pg_catalog.coalesce(previous_sequence, 0) + 1;
  new.prev_sha256 := pg_catalog.coalesce(previous_hash, pg_catalog.repeat('0',64));
  new.observed_at := pg_catalog.clock_timestamp();
  new.authority := 'RESEARCH_ONLY';
  new.allows_execution := false;
  new.allows_promotion := false;
  new.row_sha256 := pg_catalog.encode(extensions.digest(
    pg_catalog.convert_to(pg_catalog.jsonb_build_array(
      'alpha-factory-research-memory-v1',
      new.stream_id, new.sequence_number, new.idempotency_key,
      new.event_kind, new.hypothesis_id, new.dataset_sha256,
      new.payload, new.prev_sha256
    )::text, 'UTF8'), 'sha256'
  ), 'hex');
  return new;
end;
$$;

create or replace function veto.alpha_factory_research_memory_deny_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception 'Alpha Factory research memory is append-only'
    using errcode = '42501';
end;
$$;

drop trigger if exists alpha_factory_memory_before_insert on veto.alpha_factory_research_memory;
create trigger alpha_factory_memory_before_insert
before insert on veto.alpha_factory_research_memory
for each row execute function veto.alpha_factory_research_memory_insert();

drop trigger if exists alpha_factory_memory_immutable on veto.alpha_factory_research_memory;
create trigger alpha_factory_memory_immutable
before update or delete on veto.alpha_factory_research_memory
for each row execute function veto.alpha_factory_research_memory_deny_mutation();

alter table veto.alpha_factory_research_memory enable row level security;
alter table veto.alpha_factory_research_memory force row level security;

-- Do not expose private research events to ordinary browser sessions.
revoke all on veto.alpha_factory_research_memory from public, anon, authenticated;
revoke all on sequence veto.alpha_factory_research_memory_event_id_seq from public, anon, authenticated;
revoke all on function veto.alpha_factory_research_memory_insert() from public, anon, authenticated;
revoke all on function veto.alpha_factory_research_memory_deny_mutation() from public, anon, authenticated;

-- Only existing VETO background-research roles get append/read privileges.
grant select, insert on veto.alpha_factory_research_memory
  to veto_worker, veto_intelligence_runtime;
grant usage on sequence veto.alpha_factory_research_memory_event_id_seq
  to veto_worker, veto_intelligence_runtime;
grant execute on function veto.alpha_factory_research_memory_insert()
  to veto_worker, veto_intelligence_runtime;

drop policy if exists alpha_factory_research_reader on veto.alpha_factory_research_memory;
create policy alpha_factory_research_reader
  on veto.alpha_factory_research_memory for select
  to veto_worker, veto_intelligence_runtime
  using (true);

drop policy if exists alpha_factory_research_append_only on veto.alpha_factory_research_memory;
create policy alpha_factory_research_append_only
  on veto.alpha_factory_research_memory for insert
  to veto_worker, veto_intelligence_runtime
  with check (authority='RESEARCH_ONLY' and not allows_execution and not allows_promotion);
