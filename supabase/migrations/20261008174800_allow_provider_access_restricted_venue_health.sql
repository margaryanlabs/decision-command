-- Production fact: Bybit REST returned HTTP 403 and Binance REST returned
-- HTTP 451 from the worker environment. An access-restricted data provider
-- must not be mislabeled as a failed price-integrity/quarantine observation.
-- This DDL was also applied via the connected Supabase migration endpoint.
-- All existing rows remain valid; no venue is made healthy by this migration.
alter table veto.venue_health_state
    drop constraint if exists venue_health_status_check;

alter table veto.venue_health_state
    add constraint venue_health_status_check
    check (status in ('HEALTHY', 'QUARANTINED', 'ACCESS_RESTRICTED'));
