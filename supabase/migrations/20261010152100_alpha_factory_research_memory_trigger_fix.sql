-- Correct COALESCE syntax in the previously applied research receipt insert trigger.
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
  new.sequence_number := coalesce(previous_sequence, 0) + 1;
  new.prev_sha256 := coalesce(previous_hash, pg_catalog.repeat('0',64));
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

