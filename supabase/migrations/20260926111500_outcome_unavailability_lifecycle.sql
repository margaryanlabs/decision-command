-- Outcome source coverage is a fact about an immutable path, not a worker error.
-- UNAVAILABLE jobs may be explicitly requeued after a raw-data backfill or
-- a versioned source-methodology upgrade; they are never silently retried.
alter table veto.background_jobs
  drop constraint if exists background_jobs_status_check,
  add constraint background_jobs_status_check
  check (
    status = any (
      array[
        'PENDING',
        'RUNNING',
        'SUCCEEDED',
        'FAILED',
        'DEAD_LETTER',
        'UNAVAILABLE'
      ]::text[]
    )
  );

comment on column veto.background_jobs.status is
  'PENDING/RUNNING/SUCCEEDED for normal lifecycle; FAILED/DEAD_LETTER for computation faults; UNAVAILABLE for an honestly insufficient immutable source path.';
