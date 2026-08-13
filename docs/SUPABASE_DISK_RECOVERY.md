# Supabase disk recovery runbook

The current project logs show PostgreSQL repeatedly failing during startup with
`No space left on device` in `pg_wal`. Do not restart the intelligence worker
against that database: its previous design wrote trades and order-book updates
directly into Supabase and can immediately consume recovered space again.

## Safe order of operations

1. Keep the VETO intelligence worker stopped.
2. Recover database headroom through the Supabase dashboard/support path or a
   temporary disk/compute upgrade. PostgreSQL must start before SQL cleanup is
   possible.
3. Take a database backup or verify point-in-time recovery before removing any
   rows.
4. Apply `db/migrations/20260814_v80_data_plane_split.sql`.
5. Create the ClickHouse tables from `services/veto_intelligence/clickhouse/schema.sql`,
   or deliberately set `VETO_RAW_STORE_MODE=none` for a no-history pilot.
6. Deploy the refactored worker. Confirm `veto.ingestion_checkpoints` advances
   and that legacy raw tables stop growing.
7. Archive legacy raw tables if their history is valuable. Only after the
   archive is verified should an operator purge old partitions/rows and reclaim
   space. This repository intentionally contains no automatic destructive purge.

## Verification queries

```sql
select venue, symbol, feed, received_at, events_observed, raw_store_mode
from veto.ingestion_checkpoints
order by received_at desc;

select
  pg_size_pretty(pg_total_relation_size('veto.market_events')) as trades,
  pg_size_pretty(pg_total_relation_size('veto.orderbook_snapshots')) as books,
  pg_size_pretty(pg_total_relation_size('veto.feature_snapshots')) as features;
```

The first query should remain fresh. The legacy trade and order-book table sizes
must remain flat after the new worker starts.
