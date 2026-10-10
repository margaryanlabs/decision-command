# VETO Research Peer Review 021
## Internal methodology review, never independent peer review

This extends the existing working BTC Forward Paper (014), source trace (015),
quantitative descriptive compare (016), preregistered but NOT RUNNING H017
(017-019), and bounded Research Monitor (020).

### Motivation / irreversible evidence boundary
A chart can show a strongly positive virtual return and still be scientifically
meaningless. Even complete internal account reconciliation cannot determine
whether a new model discovered a predictive relation, overcame the passive
market direction, beat transaction costs under real execution, or is a
chance winner selected from many attempted models.

The 021 engine therefore adds **11 explicit scientific admission gates**,
each linked to a concrete input and an evidence reason.

| Gate | Observable source | Never infer |
| --- | --- | --- |
| Source record counts | Public operator-approved Research Monitor 020 | Independent venue authenticity |
| Source freshness & sampling | 020 market timestamps, 240s gaps, signed source clock differences | Consistent 24h uptime |
| Market provenance | VETO source class UNVERIFIED_CANONICAL_FEATURE | Exchange-signed executable bid/ask |
| Virtual accounting | Actual recent 120 and whole-run counts, most recent account math | Historical full-ledger source audit |
| Pre-registered H017 hypothesis | H017 public-projection when a protocol is operator-published | Draft code implies a registered run |
| Prospectively scored H017 sample | 1000 scored forecasts over >=7d floor | Statistical power |
| Censoring / missed H017 worker | Public H017 scored/censored/missed-worker counts | Nonrandom gaps have no bias |
| Statistical design | No validated dependence-aware inference plan | A p-value, confidence or novel law |
| Multiple testing | 3 active educational rule candidates + exploratory research | Uncorrected winning model is alpha |
| Out-of-time external replication | No independent holdout dataset/partner | Internal reruns equal independent review |
| Executable market cost | Paper trade modeled fills not real venue executions | Order fill probability or guaranteed P&L |

Outputs are strictly:
- `reviewClass="AUTOMATED_INTERNAL_METHODOLOGY_REVIEW"`
- `independentPeerReviewed=false`
- `statisticallyValidated=false`
- `researchAuthority="NOT_VALIDATED"`
- `liveTradingEnabled=false`

A `PASS_INTERNAL` is only a local consistency gate. Other dispositions:
`WARNING`, `BLOCKED`, `NOT_RUN`. The UI never invents a percentage score,
likelihood of success, alpha estimate or human peer reviewer.

### Browser surface / privacy

- New localized RU/EN/HY `/research-review`.
- Fetches **only existing public**, operator-scoped RPCs
  `veto_research_monitor_public_snapshot()` and
  `veto_research_h017_public_snapshot()`; mismatched source run IDs fail.
- If the research monitor is unavailable, the entire review is unavailable.
  If only H017 is unavailable, an explicit H017-source warning is shown; zero
  forecasts/scores are NOT invented.
- Five model observations per new recorded mark are charted from actual
  available 020 evidence, next to a count plot of 11 methodological
  dispositions. Neither visual is a Sharpe/performance predictor.
- Links from existing Forward Paper 014 and Research Monitor 020.
- JSON download exports the public report plus the exact deterministic
  gate dispositions, timestamp and caveat. Browser export is not signed,
  externally notarized or independently reviewed.

### Tests and review guardrails

`tests/academy-research-peer-review-021.test.mjs` runs during Vercel's
mandatory Academy test stage. Negative tests assert:
- Unregistered H017 returns NOT_RUN, not a fake bad model or zero score.
- Missing source returns NOT_ASSESSABLE, not a green proof.
- Stale source, bad virtual accounting and missing events block the
  integrity gates even if an attractive return is observed elsewhere.
- A positive H017 difference with 1000 prospective scores and >=7 days
  still fails independent replication, autocorrelation-aware statistics,
  multiplicity and executable market-price checks.
- Cross-run contamination is rejected before a review object is created.
- Reported missed-worker outcomes are never scored as unproblematic.

### Release

No new worker, trading permissions, database migration, external review agent,
private table grants, per-token model spend, Cron job or subscriptions.
The existing H017 operator registration is still absent and remains
explicitly controlled separately. Do not bypass the earlier connector block.
Build/test `READY` is not a claim that real mobile-browser visual QA was done.

The next scientific step is a genuinely independent,
prospectively specified statistical audit using externally sourced
market data and verified non-overlapping holdout windows — not more
automated confidence badges.
