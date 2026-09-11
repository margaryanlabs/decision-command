-- PAPER modeled partial-fill support.
--
-- This migration expands simulated execution evidence only. It does not add LIVE
-- order transport or exchange authority. Existing one-fill PAPER rows are
-- backfilled as sequence 1 and remain valid. Defaults keep a rolling old worker
-- compatible until the new route-slice materializer is healthy.

alter table veto.paper_execution_fills
  drop constraint if exists paper_execution_fills_intent_id_key;

alter table veto.paper_execution_fills
  add column if not exists fill_sequence integer,
  add column if not exists venue text;

update veto.paper_execution_fills
   set fill_sequence = coalesce(fill_sequence, 1),
       venue = coalesce(nullif(venue, ''), 'PAPER_COMPOSITE')
 where fill_sequence is null or venue is null or venue = '';

alter table veto.paper_execution_fills
  alter column fill_sequence set default 1,
  alter column fill_sequence set not null,
  alter column venue set default 'PAPER_COMPOSITE',
  alter column venue set not null;

alter table veto.paper_execution_fills
  drop constraint if exists paper_execution_fills_fill_sequence_check;
alter table veto.paper_execution_fills
  add constraint paper_execution_fills_fill_sequence_check check (fill_sequence > 0);

create unique index if not exists paper_execution_fills_intent_sequence_uq
  on veto.paper_execution_fills(intent_id, fill_sequence);
create index if not exists paper_execution_fills_intent_time_idx
  on veto.paper_execution_fills(intent_id, filled_at, fill_sequence);

-- Lifecycle v2 distinguishes individual modeled fills from aggregate intent state.
alter table veto.paper_execution_lifecycle_events
  drop constraint if exists paper_execution_lifecycle_events_state_check;
alter table veto.paper_execution_lifecycle_events
  add constraint paper_execution_lifecycle_events_state_check check (
    state in (
      'INTENT_ACCEPTED',
      'MODELED_FILLED',
      'PARTIALLY_FILLED',
      'FILLED',
      'EXPIRED',
      'CANCELLED',
      'REJECTED',
      'OUTCOME_OBSERVED',
      'RECONCILIATION_FAILED'
    )
  );

-- Aggregate PAPER outcomes are one per intent/methodology. Legacy per-fill
-- outcomes remain valid through the existing paper_fill_id index.
create unique index if not exists execution_outcomes_paper_intent_uq
  on veto.execution_outcomes(paper_intent_id, methodology_version)
  where paper_intent_id is not null and outcome_scope = 'PAPER_MODELED';

comment on column veto.paper_execution_fills.fill_sequence is
  'Deterministic 1-based modeled fill sequence within one PAPER intent.';
comment on column veto.paper_execution_fills.venue is
  'Observed route venue represented by this modeled PAPER fill; never proof of a live exchange fill.';