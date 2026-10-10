# VETO Historical Research Engine — H016 / Decision Stability

## First real operational hypothesis (10 October 2026)

The source is the **existing** public-RLS `public.veto_live_decision_history` in Supabase project `iabqsmenoiksrnyoxabz`. This is not ClickHouse order-book replay or an execution backtest. Each row is a **decision publication event**, not an independent trade.

Two specifically framed falsifiable exploratory questions:

- **H016-A:** Do observed WAIT→VETO decisions frequently revert to WAIT in ≤120 seconds? If so, inspect whether that is designed safety gating / coverage changes or potentially undesirable presentation flapping. This is *not* proof of price-direction accuracy.
- **H016-B:** Does missing `evidence_coverage` occur mostly in market-safety-origin journal rows with `model_version IS NULL` rather than admission-model rows? A null does not by itself prove the upstream feed failed.

### Read-only inspection completed Oct 10, 2026 (UTC)

Query A, a **bounded most-recent cohort**:

```sql
WITH sample AS (
  SELECT proof_id,observed_at,event_kind,decision,previous_decision,
         evidence_coverage,model_version
  FROM public.veto_live_decision_history
  WHERE symbol='BTC'
  ORDER BY observed_at DESC
  LIMIT 800
)
SELECT COUNT(*) AS observations,
 COUNT(*) FILTER (WHERE event_kind='DECISION_CHANGED') AS transitions,
 COUNT(*) FILTER (WHERE decision='WAIT') AS waits,
 COUNT(*) FILTER (WHERE decision='VETO') AS vetoes,
 COUNT(*) FILTER (WHERE evidence_coverage IS NULL) AS missing_coverage,
 COUNT(*) FILTER (WHERE model_version IS NULL) AS missing_model,
 MIN(observed_at) AS first_at, MAX(observed_at) AS last_at
FROM sample;
```

Observed: **800 events, 11 DECISION_CHANGED, 794 WAIT, 6 VETO, 582 null coverage, 577 null model**, for BTC UTC 2026-10-09 23:30:00.119 through 2026-10-10 11:18:36.424. Missingness highly overlaps the non-model rows; validate by source-type segmentation before using data completeness KPIs.

Query B, **most recent 300 decision-change events across all assets**, NOT a per-asset random or independent sample:

```sql
WITH sample AS (
 SELECT symbol,observed_at,decision,previous_decision,event_kind
 FROM public.veto_live_decision_history
 WHERE event_kind='DECISION_CHANGED'
 ORDER BY observed_at DESC LIMIT 300
)
SELECT symbol,COUNT(*) AS events,
 COUNT(*) FILTER (WHERE previous_decision='WAIT' AND decision='VETO') AS wait_to_veto,
 COUNT(*) FILTER (WHERE previous_decision='VETO' AND decision='WAIT') AS veto_to_wait
FROM sample GROUP BY symbol ORDER BY events DESC;
```

Observed among these **300 latest changes**: DOGE 52 (26→26), AVAX 40 (20→20), XRP 38 (19→19), LINK 38 (19→19), BNB 35 (17→18), SUI 30 (15→15), SOL 24 (12→12), BTC 19 (10→9), AAVE 14 (7→7), ETH 10 (5→5). The near-perfect balance suggests frequent alternation, *not evidence of a real-money profit or a discovered strategy*. Exact durations require chronological pairing and right-censoring.

### H016 web lab contract

- On-demand only; no autonomous background scheduler.
- For a user-selected asset, fetch most recent ≤600 public decision journal events plus ≤300 explicitly `DECISION_CHANGED` events, with unchanged server-side RLS.
- Deterministic parser: UTC timestamps, fixed event vocabulary, de-duplicate proof slugs, sort chronologically, reject invalid cross-asset/future events, source-conditional null coverage.
- Compute descriptive event composition and ≤120s short-lived VETO reversal counts **only when a following observed transition exists**; mark incomplete tail/right-censor and hard 300-row sample cap.
- Display first/last observation time and truncation; expose method + JSON capsule with *aggregated statistics only*, no user-private positions, raw venue data, or exchange orderbook records.
- Low sample sizes have descriptive counts only. No significance, alpha, false-veto rate, win rate, avoided losses or model promotion implied.
- Research capsules must not trigger trading authority or be automatically fed into the bot.

### Scientific next gate (NOT implemented by H016)

To test `WAIT avoided loss` or a directional trading edge, acquire a **bitemporal, versioned decision-before-price close join** with exactly defined instrument/venue, exchange event timestamps, lag limits, historical funding/spread/slippage/fees, a fixed action policy, de-overlap/embargo, walk-forward freeze and independent out-of-time evaluation. From the current decision journal alone these quantities cannot be validly computed. Production ClickHouse snapshots may support later joins but have separate licensing, retention and time-integrity constraints.
