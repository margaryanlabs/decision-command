# Financial Frontier H017 — cross-asset replication check (BTC / ETH / SOL)

**Margaryan Labs · 10 October 2026 UTC · research note · descriptive operational evidence**

## Research question

Does the previously observed short WAIT → VETO → WAIT cycle appear on more than BTC, and are the published cause codes consistent across BTC, ETH and SOL? This is a **replication of a telemetry pattern**, not replication of a profitable trading strategy.

## Source, grain and method

Authoritative first-party data is `public.veto_live_decision_history`. For **each asset**, the latest **150 events** with `event_kind = DECISION_CHANGED` are selected **first**. This prevents BTC's higher recording frequency from crowding out ETH/SOL. We inspect **450 transition events**, with overlapping time windows and non-independent market conditions. Each transition event is a publisher record, not an exchange trade and not a fresh independent opportunity.

Executed read-only SQL:

```sql
WITH btc AS (
 SELECT symbol,observed_at,decision,previous_decision,summary_code,market_state,safety_verdict
 FROM public.veto_live_decision_history
 WHERE symbol='BTC' AND event_kind='DECISION_CHANGED'
 ORDER BY observed_at DESC LIMIT 150
), eth AS (
 SELECT symbol,observed_at,decision,previous_decision,summary_code,market_state,safety_verdict
 FROM public.veto_live_decision_history
 WHERE symbol='ETH' AND event_kind='DECISION_CHANGED'
 ORDER BY observed_at DESC LIMIT 150
), sol AS (
 SELECT symbol,observed_at,decision,previous_decision,summary_code,market_state,safety_verdict
 FROM public.veto_live_decision_history
 WHERE symbol='SOL' AND event_kind='DECISION_CHANGED'
 ORDER BY observed_at DESC LIMIT 150
), cohort AS (
 SELECT * FROM btc UNION ALL SELECT * FROM eth UNION ALL SELECT * FROM sol
)
SELECT symbol, COUNT(*) change_events,
 COUNT(*) FILTER (WHERE previous_decision='WAIT' AND decision='VETO') veto_starts,
 COUNT(*) FILTER (WHERE previous_decision='WAIT' AND decision='VETO'
   AND summary_code='MARKET_SAFETY_BLOCK') safety_block_starts,
 COUNT(*) FILTER (WHERE previous_decision='WAIT' AND decision='VETO'
   AND summary_code='MARKET_STATE_NO_DATA') no_data_starts,
 COUNT(*) FILTER (WHERE previous_decision='VETO' AND decision='WAIT'
   AND safety_verdict='VETO') wait_with_effective_veto,
 COUNT(*) FILTER (WHERE previous_decision='VETO' AND decision='WAIT'
   AND market_state='OBSERVE') observe_restores
FROM cohort GROUP BY symbol ORDER BY symbol;
```

## Observed data (direct DB query on 10 October)

| Asset | Changes | WAIT→VETO | Of which MARKET_SAFETY_BLOCK | Of which NO_DATA | VETO→WAIT with effective safety=VETO | VETO→WAIT with OBSERVE |
|---|---:|---:|---:|---:|---:|---:|
| BTC | 150 | 75 | 63 | 5 | 41 | 32 |
| ETH | 150 | 75 | 67 | 6 | 43 | 31 |
| SOL | 150 | 75 | 68 | 5 | 48 | 23 |

Direct chronological pairs using `LEAD(observed_at)` within each asset's *selected 150* events, in ascending observed time:

| Asset | WAIT→VETO starts | Next logged transition = VETO→WAIT | Observed reversals within 120 sec | Median seconds to next recorded transition |
|---|---:|---:|---:|---:|
| BTC | 75 | 75 | **75** | **38.4** |
| ETH | 75 | 75 | **73** | **37.6** |
| SOL | 75 | 75 | **73** | **37.7** |

**Important:** these medians are descriptive, not confidence intervals. All three datasets share the same publication pipeline and potentially correlated feeds. This is not three independent scientific replications. Exact observation timestamp range is determined by the selected latest-150 window and will move as new events arrive. Re-run the frozen SQL against an immutable snapshot before publishing any strong causal claim.

## What this actually tells us

1. A rapid VETO-state reversal pattern is visible in **all three assets**, not only BTC. Near-equal medians (~38s) suggest examining common policy/state timing and the cadence of source refresh/publication before attributing the behavior to independently varying market microstructure.
2. Most observed WAIT→VETO starts are labeled MARKET_SAFETY_BLOCK (BTC 63/75, ETH 67/75, SOL 68/75). This is **not** independent proof the raw safety engine should block or was wrong; it is a publication reason.
3. Many VETO→WAIT events display `safety_verdict='VETO'`. The public publisher computes an **effective** safety verdict, and `_effective_safety_verdict` returns VETO when market state is WAIT. Consequently, apparent published contradictions do not automatically indicate real trade execution or bypass of hard risk gates.

## Developer source contract

`services/veto_intelligence/veto_intelligence/live_proof_worker.py` runs `publish_live_regime_once` then `publish_live_proof_once` over the selected assets, with `VETO_LIVE_PROOF_INTERVAL_SECONDS` default 3 (valid range 1–60). The *actual* deployment configuration, upstream publisher period, data collection and event-time behavior have **not** been verified here. The observed ~38s timing is **not** explained by the default 3-second loop without further evidence; do not assume they are directly the same cadence.

`services/veto_intelligence/veto_intelligence/live_proof_publisher.py` records changes via `classify_proof_event` and publishes `snapshot.safety_verdict` as the **effective** verdict derived by `_effective_safety_verdict`.

## New falsifiable H018 hypotheses

- **H018-A (publisher-induced cadence):** after matching source event timestamps, market_state and actual worker logs, the observed ~38s reversal median is explained by a common publisher or upstream clock, not a random market-direction reversal. Reject if no matching cadence/time integrity.
- **H018-B (telemetry distinction):** adding a safe internal distinction between RAW_SAFETY_VERDICT and EFFECTIVE_POLICY_VERDICT reduces user-facing apparent contradictions without changing the underlying hard-veto execution decisions. Validate with paired snapshots, not just cosmetic relabeling.
- **H018-C (real economic value):** only a pre-registered, independent *point-in-time* join with licensed market candles, spread, fees, funding, slippage and venue identity can estimate whether any VETO interval avoided loss or forfeited upside. A profit claim is explicitly excluded at H017.

**No automatic algorithm changes** follow from these results. A safety policy can fluctuate frequently for valid reasons; do not smooth, debounce or override hard risk gates without incident analysis, counterfactuals and explicit governance.
