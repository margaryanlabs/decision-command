-- VETO V50 — readiness query indexes
--
-- Runtime health checks ask for the newest observed timestamp across trade,
-- order-book and feature feeds. These indexes keep that probe O(log n)
-- as the ingestion tables grow, instead of scanning recent history.

create index if not exists market_events_received_ts_idx
  on veto.market_events (received_ts desc);

create index if not exists orderbook_snapshots_received_ts_idx
  on veto.orderbook_snapshots (received_ts desc);

create index if not exists feature_snapshots_event_ts_idx
  on veto.feature_snapshots (event_ts desc);
