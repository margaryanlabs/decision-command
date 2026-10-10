# VETO RESEARCH MONITOR 020
## Observe the observing system — read-only, operator-approved science health

**Scope:** Forward Paper 014, Evidence Observatory 015, Scientific Review 016, optional separate H017. This is evidence **health**, not a mathematical discovery, validated alpha, venue execution or an independent oracle.

### The question this feature answers

> Are new source observations still appearing, is each accepted event backed by all five separate virtual equity records, and do persisted monetary values actually reconcile?

The existing VETO sampling worker continues to write five cost-accounted model portfolios. The 020 monitor does **not** run a duplicate trading service, publish private data, backfill events, enable H017 registration or make any changes to the experiments. It computes a fresh **read-only** report from the already-published experiment's underlying Postgres tables and displays it at `/research-health` (linked from the homepage Forward panel, Forward Paper 014 and Frontier H017).

### Ground truth of the checks

The privileged but bounded `veto_forward_projection.research_monitor_snapshot()` query is kept in an unexposed SQL schema. A minimal `public.veto_research_monitor_public_snapshot()` SECURITY INVOKER wrapper is the only Data API access point. Both return **NULL** unless an operator explicitly published a run; any attached H017 metadata is also returned **only if that specific hypothesis is publicly released** and its source experiment is published.

**Full-experiment COUNTS (not a lifetime value audit):**

1. `reportedObservations` vs actual `count(*)` of persisted source events.
2. `expectedEquityPoints=reportedObservations × modelCount` vs actually persisted total equity rows.
3. Count of model accounts (fixed expectation for 014 is five).
4. Latest source market timestamp vs the actual last persisted accepted event.

**Latest-120 bounded evidence, independently recomputed in SQL:**

1. For every distinct source event: number of equity rows, and number that violate persisted `equity_usd ≈ cash_usd + virtual_exposure_usd`.
2. Latest actual virtual model snapshots verified against independent model state `model.cash_usd + model.quantity × latest_source_price ≈ latest_recorded_equity`.
3. Chronological source gap seconds, >240s gaps, largest observed gap, median event-vs-receipt clock delta, negative source-clock deltas.
4. Latest-source freshness on the CLIENT (with 10-second clock tick) and fresh server queries every 60 seconds WHILE THE PAGE IS OPEN. No fake background alert service or always-on monitoring claim.
5. Public H017 registration, prediction, outcome and missed-worker counts — if and ONLY if an operator has approved publication. When H017 is not published, display an explicit standby rather than implying there are zero private studies or predicting outcomes.

### How to read the statuses

- `RECORDING`: current source data under 180 seconds old and the inspected internal ledger counts/last 120 records align. Does not imply a verified trading advantage.
- `SAMPLING_WARNING`: missed intervals >240 seconds or virtual risk-stop evidence. The source is still displayed without filling gaps.
- `SOURCE_DELAYED`: latest market source event older than 180 seconds, or event timestamp significantly in the future.
- `ACCOUNTING_HOLD`: missing or excess model rows, mismatch in run/observation counter, or discrepancies in the most recent inspected equity values.
- `NO_OBSERVATIONS`: no actual forward data to show. Never generate sample bars or a fake score.

Negative clock deltas are reported as warnings; the data is still unverified against an independent exchange source. Browser network errors fail closed and preserve no stale-good badge.

### Unchanging scientific boundaries

All reports have `researchAuthority=NOT_VALIDATED`, `dataAuthenticity=UNVERIFIED_CANONICAL_FEATURE`, `tradingEnabled=false`. The exact history beyond the most recent 120 events is NOT fully reaudited for model math: whole-dataset **counts** cannot prove no earlier accounting anomalies. No 24/7 independent alert worker or third-party time attestation is implied.

The browser can export its **sanitized published report** and calculated status as self-describing JSON for inspection. No access to unapproved private tables, no secrets, no live brokerage, no extra Railway instance.

### Release verification

- Additive SQL: `db/migrations/20261010_research_monitor_020.sql`; first tested inside `BEGIN; ... SELECT public.veto_research_monitor_public_snapshot(); ROLLBACK;` on the VETO Supabase production project, confirming concrete BTC source and model event records.
- Strict public parser: `src/domain/education/research-monitor-020.ts` rejects any change of science authority, source signature claim, live trade flag, unexpected schema/protocol, inconsistent time sequence or invalid model/observation count.
- Public data quality suite: `tests/academy-research-monitor-020.test.mjs` gates mainline Vercel prebuild; covers simulated source stalls, ledger mismatch, suspicious gaps, chronology attacks and an H017 standby.
- Browser visual inspection is separate from compiler/unit-test acceptance and should be completed before claiming a polished visual experience on every screen.

**Not a fix for H017 registration.** That remains opt-in with a prior blocked operator request; no workaround or silent enrollment is included.
