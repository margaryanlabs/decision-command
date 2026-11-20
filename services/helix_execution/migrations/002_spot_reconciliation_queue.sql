-- Apply after 001_spot_worker.sql to the dedicated HELIX execution database.
begin;

alter table helix_execution.spot_decisions add column reconcile_after timestamptz;

create index helix_spot_recovery_due
  on helix_execution.spot_decisions
    (coalesce(reconcile_after, observed_at), observed_at, id)
  where disposition in ('dispatch_claimed', 'reconcile');

create function helix_execution.claim_spot_reconciliation()
returns table(id uuid, account_id uuid, order_observed_at jsonb)
language sql security definer set search_path = ''
as $$
  with due as (
    select d.id
    from helix_execution.spot_decisions d
    where d.disposition in ('dispatch_claimed', 'reconcile')
      and d.observed_at <= statement_timestamp() - interval '60 seconds'
      and (d.reconcile_after is null or d.reconcile_after <= statement_timestamp())
    order by coalesce(d.reconcile_after, d.observed_at), d.observed_at, d.id
    for update skip locked
    limit 1
  )
  update helix_execution.spot_decisions d
  set reconcile_after = statement_timestamp() + interval '60 seconds'
  from due
  where d.id = due.id
  returning d.id, d.account_id, d.order_spec->'observedAt'
$$;

revoke all on function helix_execution.claim_spot_reconciliation() from public;
grant execute on function helix_execution.claim_spot_reconciliation() to veto_helix_worker;
commit;
