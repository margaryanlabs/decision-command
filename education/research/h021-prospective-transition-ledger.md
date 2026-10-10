# FINANCIAL FRONTIER H021 — Prospectively captured VETO event receipts

10 October 2026. Margaryan Labs. **Status: prospective registration infrastructure, NOT economic edge validation.**

## What is new and what is not

H020 retrospectively selects older WAIT↔VETO events, then retrieves candles that have already happened. H021 instead **freezes the first eligible VETO publication time in the production DB before new events** and asks a DB-clock pg_cron job to append immutable receipts only for new transitions within a strictly bounded period after their publisher timestamp. The registration timestamp is server-generated. No historical event published before the frozen time can join H021.

This genuinely improves event selection against hindsight, but it **does not independently attest the original worker's market state**, certify the external venue, or capture future candles at the event time. The event fingerprint originates from the same VETO publisher, NOT an independent exchange. Public minute OHLC data is later retrieved on demand for display; history may expire after 70 hours.

**Never claim real PnL, savings, model win rate, avoided loss, execution fills, independent holdout or validated financial alpha.**

## Frozen event-registration contract

- Protocol: `VETO-H021-PROSPECTIVE-PUBLISHED-TRANSITIONS-V1`.
- DB-controlled `registered_at=clock_timestamp()`, `first_eligible_created_at=registered_at+2m`.
- Universe: BTC, ETH, SOL, event kind DECISION_CHANGED only.
- Directions: direct WAIT→VETO and VETO→WAIT.
- All new matching events captured, not selective historical winners.
- Source eligibility: 15–120 seconds between event publication `created_at` and immutable DB `captured_at`; source `observed_at <= created_at`, source-to-publication latency ≤120 seconds.
- Cron: every minute, bounded last 115 seconds, source event age ≥15 seconds, max 120 events/iteration; `INSERT ... ON CONFLICT DO NOTHING`, unique immutable original proof ID.
- Tables: `public.veto_research_h021_protocol`, `public.veto_research_h021_events`, anon/authenticated SELECT only, RLS enabled; privileged pg_cron is the only routine that INSERTs.
- Two permanent `before UPDATE or DELETE` triggers fail closed; a fresh INSERT is checked against the *actual original* public proof ID, slug, symbol, times, direction, summary and fingerprint, with database timestamp overwrite. No arbitrary user-supplied registration times.

The job is **scheduled**, which is not the same as a successfully recorded event. Always verify `cron.job_run_details`, public event count and timestamps before claiming a capture occurred. The initial result may truthfully contain zero registered events.

## Delayed market verification (not independent attestation)

The web lab selects prospective DB-registered cases, after ≥60min maturity and within 70h rolling market-provider history. On explicit click, uses the H020 existing 60 consecutive Binance USDⓈ-M or Hyperliquid public 1m OHLC bars for 5/15/60m descriptive outcomes. Provider errors, missing bars, malformed or nonmonotonic timestamps stay missing. Price data is **requested later**, not stamped by the same registration job and not cryptographically signed by exchanges.

Selection for display is bounded at 6 onset and 6 release cases **per asset**, with ≥60min separation. The immutable DB event ledger includes *all* matching new events, including those not selected for on-screen price studies.

## Scientific gates

H021 establishes time-of-decision registration but does not estimate the counterfactual action a user would have taken, commissions, spread, funding, realistic liquidity, exchange delay, orderbook or independent market validation. Only prospective AFTER-registration events may be used. Avoid comparing H020 retrospective winners with H021 as though both are untouched control samples.

Later phases require immutable *independent venue quotes and funding* captured prospectively at the time, a preregistered executable reference policy, account-level risk, market-neutral controls and an untouched time-based holdout. No financial recommendations or trading privileges are derived from this research.

## Audit

The frontend uses only public RLS SELECT, never registration INSERT; production migration creates the registration and cron schedule. The dossier export includes protocol rules, DB receipts, observed price audit (if user explicitly ran it), and the limit: later-retrieved market prices not attested at source time.
